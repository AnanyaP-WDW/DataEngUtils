use arrow_array::{
    Array, ArrayRef, BooleanArray, Float64Array, Int64Array, RecordBatch, Scalar, StringArray,
};
use arrow_arith::boolean::{and, not, or};
use arrow_cast::cast;
use arrow_ord::cmp::{eq, gt, gt_eq, lt, lt_eq, neq};
use arrow_schema::{DataType, SchemaRef};
use arrow_select::concat::concat_batches;
use arrow_select::filter::filter_record_batch;
use parquet::basic::LogicalType;
use parquet::file::metadata::RowGroupMetaData;
use parquet::file::statistics::Statistics;
use serde::{Deserialize, Serialize};

use crate::format::{format_cell, stats_min_max, stats_null_count};
use crate::parquet::{ensure_decode_budget, reader_builder, write_arrow_batches};
use crate::types::{err, ConversionOutput, EngineError, EngineResult};

const PREVIEW_ROWS: usize = 1000;

// ---------------------------------------------------------------------------
// Query IR (crosses the boundary as a JSON string)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Default, Deserialize, Serialize, PartialEq)]
pub struct Query {
    #[serde(default)]
    pub select: Vec<String>,
    #[serde(default)]
    pub filter: Option<Filter>,
    #[serde(default)]
    pub offset: Option<usize>,
    #[serde(default)]
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Filter {
    And { filters: Vec<Filter> },
    Or { filters: Vec<Filter> },
    Not { filter: Box<Filter> },
    Cmp { column: String, op: Op, value: Literal },
    In { column: String, values: Vec<Literal> },
    IsNull { column: String, negated: bool },
}

#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Op {
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(tag = "kind", content = "value", rename_all = "snake_case")]
pub enum Literal {
    Int(i64),
    /// Integers above JS's safe range arrive as decimal text so they stay exact.
    IntString(String),
    Float(f64),
    Str(String),
    Bool(bool),
    Null,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
    pub matched_rows: usize,
    pub returned_rows: usize,
    pub total_rows: usize,
}

// ---------------------------------------------------------------------------
// Predicate evaluation
// ---------------------------------------------------------------------------

fn column_array(batch: &RecordBatch, name: &str) -> EngineResult<ArrayRef> {
    let index = batch
        .schema()
        .index_of(name)
        .map_err(|_| EngineError::new("query-column", format!("Column \"{name}\" not found.")))?;
    Ok(batch.column(index).clone())
}

fn apply_op(op: Op, lhs: &dyn Array, rhs: &dyn arrow_array::Datum) -> EngineResult<BooleanArray> {
    let result = match op {
        Op::Eq => eq(&lhs, rhs),
        Op::Ne => neq(&lhs, rhs),
        Op::Lt => lt(&lhs, rhs),
        Op::Le => lt_eq(&lhs, rhs),
        Op::Gt => gt(&lhs, rhs),
        Op::Ge => gt_eq(&lhs, rhs),
    };
    result.map_err(|error| err("query-compare", error))
}

/// Compare a column to a literal, casting the column to a comparable type.
fn comparison(array: &ArrayRef, op: Op, literal: &Literal) -> EngineResult<BooleanArray> {
    let dtype = array.data_type();

    if dtype.is_numeric() {
        let int_value = match literal {
            Literal::Int(value) => Some(*value),
            Literal::IntString(raw) => raw.parse::<i64>().ok(),
            _ => None,
        };
        if let Some(value) = int_value {
            let lhs = if dtype == &DataType::Int64 {
                array.clone()
            } else {
                cast(array, &DataType::Int64).map_err(|error| err("query-cast", error))?
            };
            return apply_op(op, lhs.as_ref(), &Scalar::new(Int64Array::from_value(value, 1)));
        }
        let value = match literal {
            Literal::Float(value) => *value,
            Literal::Int(value) => *value as f64,
            _ => {
                return Err(EngineError::new(
                    "query-type",
                    "Numeric column compared to a non-numeric value.",
                ))
            }
        };
        let lhs = if dtype == &DataType::Float64 {
            array.clone()
        } else {
            cast(array, &DataType::Float64).map_err(|error| err("query-cast", error))?
        };
        return apply_op(op, lhs.as_ref(), &Scalar::new(Float64Array::from_value(value, 1)));
    }

    if matches!(
        dtype,
        DataType::Utf8 | DataType::LargeUtf8 | DataType::Utf8View
    ) {
        let Literal::Str(value) = literal else {
            return Err(EngineError::new(
                "query-type",
                "Text column compared to a non-text value.",
            ));
        };
        let lhs = if dtype == &DataType::Utf8 {
            array.clone()
        } else {
            cast(array, &DataType::Utf8).map_err(|error| err("query-cast", error))?
        };
        return apply_op(op, lhs.as_ref(), &Scalar::new(StringArray::from(vec![value.as_str()])));
    }

    if dtype == &DataType::Boolean {
        let Literal::Bool(value) = literal else {
            return Err(EngineError::new(
                "query-type",
                "Boolean column compared to a non-boolean value.",
            ));
        };
        if !matches!(op, Op::Eq | Op::Ne) {
            return Err(EngineError::new(
                "query-type",
                "Boolean columns only support = and !=.",
            ));
        }
        return apply_op(op, array.as_ref(), &Scalar::new(BooleanArray::from(vec![*value])));
    }

    Err(EngineError::new(
        "query-unsupported",
        format!("Cannot filter on a column of type {dtype:?}."),
    ))
}

fn evaluate(batch: &RecordBatch, filter: &Filter) -> EngineResult<BooleanArray> {
    let rows = batch.num_rows();
    match filter {
        Filter::And { filters } => {
            let mut acc = BooleanArray::from(vec![true; rows]);
            for child in filters {
                acc = and(&acc, &evaluate(batch, child)?).map_err(|error| err("query-and", error))?;
            }
            Ok(acc)
        }
        Filter::Or { filters } => {
            let mut acc = BooleanArray::from(vec![false; rows]);
            for child in filters {
                acc = or(&acc, &evaluate(batch, child)?).map_err(|error| err("query-or", error))?;
            }
            Ok(acc)
        }
        Filter::Not { filter } => {
            not(&evaluate(batch, filter)?).map_err(|error| err("query-not", error))
        }
        Filter::Cmp { column, op, value } => {
            comparison(&column_array(batch, column)?, *op, value)
        }
        Filter::In { column, values } => {
            let array = column_array(batch, column)?;
            let mut acc: Option<BooleanArray> = None;
            for value in values {
                let mask = comparison(&array, Op::Eq, value)?;
                acc = Some(match acc {
                    None => mask,
                    Some(current) => {
                        or(&current, &mask).map_err(|error| err("query-in", error))?
                    }
                });
            }
            acc.ok_or_else(|| EngineError::new("query-in", "IN list is empty."))
        }
        Filter::IsNull { column, negated } => {
            let array = column_array(batch, column)?;
            let mask = BooleanArray::from_iter((0..rows).map(|index| Some(array.is_null(index))));
            if *negated {
                not(&mask).map_err(|error| err("query-not", error))
            } else {
                Ok(mask)
            }
        }
    }
}

fn filter_batches(
    batches: &[RecordBatch],
    filter: Option<&Filter>,
) -> EngineResult<(Vec<RecordBatch>, usize)> {
    let Some(filter) = filter else {
        let matched = batches.iter().map(RecordBatch::num_rows).sum();
        return Ok((batches.to_vec(), matched));
    };

    let mut filtered: Vec<RecordBatch> = Vec::with_capacity(batches.len());
    let mut matched = 0usize;
    for batch in batches {
        let mask = evaluate(batch, filter)?;
        let kept = filter_record_batch(batch, &mask).map_err(|error| err("query-filter", error))?;
        matched += kept.num_rows();
        if kept.num_rows() > 0 {
            filtered.push(kept);
        }
    }
    Ok((filtered, matched))
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

/// Apply the query (filter -> project -> offset/limit) and return one batch
/// plus the total number of rows matching the filter before offset/limit.
fn run_query_with_count(
    schema: &SchemaRef,
    batches: &[RecordBatch],
    query: &Query,
) -> EngineResult<(RecordBatch, usize)> {
    let (filtered, matched) = filter_batches(batches, query.filter.as_ref())?;

    let (out_schema, projected) = if query.select.is_empty() {
        (schema.clone(), filtered)
    } else {
        crate::parquet::project(schema, filtered, &query.select)?
    };

    let merged = if projected.is_empty() {
        empty_batch(&out_schema)?
    } else {
        concat_batches(&out_schema, &projected).map_err(|error| err("query-concat", error))?
    };

    let total = merged.num_rows();
    let offset = query.offset.unwrap_or(0).min(total);
    let length = query
        .limit
        .map_or(total - offset, |limit| limit.min(total - offset));
    Ok((merged.slice(offset, length), matched))
}

/// Apply the query (project -> filter -> offset/limit) and return one batch.
pub fn run_query(
    schema: &SchemaRef,
    batches: &[RecordBatch],
    query: &Query,
) -> EngineResult<RecordBatch> {
    Ok(run_query_with_count(schema, batches, query)?.0)
}

fn empty_batch(schema: &SchemaRef) -> EngineResult<RecordBatch> {
    let columns: Vec<ArrayRef> = schema
        .fields()
        .iter()
        .map(|field| arrow_array::new_null_array(field.data_type(), 0))
        .collect();
    RecordBatch::try_new(schema.clone(), columns).map_err(|error| err("query-empty", error))
}

pub fn query_preview(_name: &str, bytes: &[u8], query: &Query) -> EngineResult<QueryResult> {
    let builder = reader_builder(bytes)?;
    ensure_decode_budget(builder.metadata())?;
    let schema = builder.schema().clone();
    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    let batches: Vec<RecordBatch> = reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("parquet-read", error))?;

    let total_rows: usize = batches.iter().map(RecordBatch::num_rows).sum();
    let (result, matched_rows) = run_query_with_count(&schema, &batches, query)?;

    let columns = result
        .schema()
        .fields()
        .iter()
        .map(|field| field.name().clone())
        .collect::<Vec<_>>();
    let returned_rows = result.num_rows();
    let preview_len = returned_rows.min(PREVIEW_ROWS);
    let rows = (0..preview_len)
        .map(|row| {
            (0..result.num_columns())
                .map(|column| format_cell(result.column(column).as_ref(), row))
                .collect()
        })
        .collect();

    Ok(QueryResult {
        columns,
        rows,
        matched_rows,
        returned_rows,
        total_rows,
    })
}

pub fn export_query(bytes: &[u8], query: &Query, format: &str) -> EngineResult<ConversionOutput> {
    let builder = reader_builder(bytes)?;
    ensure_decode_budget(builder.metadata())?;
    let schema = builder.schema().clone();
    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    let batches: Vec<RecordBatch> = reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("parquet-read", error))?;
    let result = run_query(&schema, &batches, query)?;

    let output = match format {
        "csv" => write_csv(&result)?,
        "parquet" => write_arrow_batches(result.schema(), std::slice::from_ref(&result), "snappy")?,
        "json" => crate::json::json_bytes(std::slice::from_ref(&result))?,
        other => {
            return Err(EngineError::new(
                "query-format",
                format!("Unsupported export format: {other}"),
            ))
        }
    };

    Ok(ConversionOutput {
        bytes: output,
        row_count: result.num_rows(),
        column_count: result.num_columns(),
    })
}

fn write_csv(batch: &RecordBatch) -> EngineResult<Vec<u8>> {
    use arrow_csv::WriterBuilder;
    let mut buffer = Vec::new();
    {
        let mut writer = WriterBuilder::new().build(&mut buffer);
        writer.write(batch).map_err(|error| err("csv-write", error))?;
    }
    Ok(buffer)
}

// ---------------------------------------------------------------------------
// Row-group pruning (statistics only)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct FilterColumnStat {
    pub name: String,
    pub min: Option<String>,
    pub max: Option<String>,
    pub null_count: Option<i64>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct RowGroupPrune {
    pub index: usize,
    pub row_count: usize,
    pub can_match: bool,
    pub reason: String,
    pub columns: Vec<FilterColumnStat>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct PruneResult {
    pub row_groups: Vec<RowGroupPrune>,
    pub pruned: usize,
    pub scanned: usize,
    pub has_statistics: bool,
}

pub fn prune_row_groups(bytes: &[u8], filter: &Filter) -> EngineResult<PruneResult> {
    let builder = reader_builder(bytes)?;
    let metadata = builder.metadata().clone();
    let columns = filter_columns(filter);

    let mut has_statistics = false;
    let mut row_groups = Vec::new();

    for (index, group) in metadata.row_groups().iter().enumerate() {
        let stats = columns
            .iter()
            .map(|name| {
                let chunk = group
                    .columns()
                    .iter()
                    .find(|chunk| chunk.column_path().parts().first().map(String::as_str) == Some(name.as_str()));
                match chunk {
                    Some(chunk) => match chunk.statistics() {
                        Some(statistics) => {
                            has_statistics = true;
                            let (min, max) = stats_min_max(
                                statistics,
                                chunk.column_descr().logical_type_ref(),
                            );
                            FilterColumnStat {
                                name: name.clone(),
                                min,
                                max,
                                null_count: stats_null_count(statistics).map(|value| value as i64),
                            }
                        }
                        None => FilterColumnStat {
                            name: name.clone(),
                            min: None,
                            max: None,
                            null_count: None,
                        },
                    },
                    None => FilterColumnStat {
                        name: name.clone(),
                        min: None,
                        max: None,
                        null_count: None,
                    },
                }
            })
            .collect::<Vec<_>>();

        let (can_match, reason) = can_match_group(group, filter);
        row_groups.push(RowGroupPrune {
            index,
            row_count: group.num_rows() as usize,
            can_match,
            reason,
            columns: stats,
        });
    }

    let pruned = row_groups.iter().filter(|group| !group.can_match).count();
    let scanned = row_groups.len() - pruned;

    Ok(PruneResult {
        row_groups,
        pruned,
        scanned,
        has_statistics,
    })
}

fn filter_columns(filter: &Filter) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    fn walk(filter: &Filter, names: &mut Vec<String>) {
        match filter {
            Filter::And { filters } | Filter::Or { filters } => {
                for child in filters {
                    walk(child, names);
                }
            }
            Filter::Not { filter } => walk(filter, names),
            Filter::Cmp { column, .. } | Filter::In { column, .. } | Filter::IsNull { column, .. } => {
                if !names.contains(column) {
                    names.push(column.clone());
                }
            }
        }
    }
    walk(filter, &mut names);
    names
}

enum Bounds {
    Int(i128, i128),
    Float(f64, f64),
    Bytes(Vec<u8>, Vec<u8>),
}

fn is_unsigned(logical: Option<&LogicalType>, bit_width: i8) -> bool {
    matches!(
        logical,
        Some(LogicalType::Integer(int)) if !int.is_signed && int.bit_width == bit_width
    )
}

fn bounds(stats: &Statistics, logical: Option<&LogicalType>) -> Option<Bounds> {
    let bounds = match stats {
        Statistics::Int32(s) => {
            let (min, max) = (s.min_opt()?, s.max_opt()?);
            if is_unsigned(logical, 32) {
                Bounds::Int(*min as u32 as i128, *max as u32 as i128)
            } else {
                Bounds::Int(*min as i128, *max as i128)
            }
        }
        Statistics::Int64(s) => {
            let (min, max) = (s.min_opt()?, s.max_opt()?);
            if is_unsigned(logical, 64) {
                Bounds::Int(*min as u64 as i128, *max as u64 as i128)
            } else {
                Bounds::Int(*min as i128, *max as i128)
            }
        }
        Statistics::Float(s) => Bounds::Float(*s.min_opt()? as f64, *s.max_opt()? as f64),
        Statistics::Double(s) => Bounds::Float(*s.min_opt()?, *s.max_opt()?),
        Statistics::ByteArray(s) => {
            // Truncated stats are only safe if the writer widened the max;
            // requiring exact bounds keeps pruning conservative.
            if !(s.min_is_exact() && s.max_is_exact()) {
                return None;
            }
            Bounds::Bytes(s.min_opt()?.data().to_vec(), s.max_opt()?.data().to_vec())
        }
        Statistics::FixedLenByteArray(s) => {
            if !(s.min_is_exact() && s.max_is_exact()) {
                return None;
            }
            Bounds::Bytes(s.min_opt()?.data().to_vec(), s.max_opt()?.data().to_vec())
        }
        Statistics::Boolean(_) | Statistics::Int96(_) => return None,
    };

    match &bounds {
        Bounds::Int(min, max) if min > max => None,
        Bounds::Float(min, max) if min.is_nan() || max.is_nan() || min > max => None,
        Bounds::Bytes(min, max) if min > max => None,
        _ => Some(bounds),
    }
}

/// Returns whether the row group *can* contain a matching row (conservative).
fn can_match_group(group: &RowGroupMetaData, filter: &Filter) -> (bool, String) {
    match filter {
        Filter::Cmp { column, op, value } => {
            let Some(chunk) = group.columns().iter().find(|chunk| {
                chunk.column_path().parts().first().map(String::as_str) == Some(column.as_str())
            }) else {
                return (true, "column not in row group".to_string());
            };
            let Some(statistics) = chunk.statistics() else {
                return (true, "no statistics".to_string());
            };
            match cmp_can_match(
                statistics,
                chunk.column_descr().logical_type_ref(),
                *op,
                value,
            ) {
                Some(true) => (true, "within range".to_string()),
                Some(false) => (false, "outside range".to_string()),
                None => (true, "range unknown".to_string()),
            }
        }
        Filter::IsNull { column, negated } => {
            let Some(statistics) = group
                .columns()
                .iter()
                .find(|chunk| {
                    chunk.column_path().parts().first().map(String::as_str) == Some(column.as_str())
                })
                .and_then(|chunk| chunk.statistics())
            else {
                return (true, "no statistics".to_string());
            };
            let null_count = stats_null_count(statistics).map(|value| value as i64);
            let rows = group.num_rows();
            match null_count {
                Some(0) if !negated => (false, "no nulls".to_string()),
                Some(count) if *negated && count == rows => (false, "all null".to_string()),
                Some(_) => (true, "may match".to_string()),
                None => (true, "no null count".to_string()),
            }
        }
        Filter::And { filters } => {
            for child in filters {
                let (can, reason) = can_match_group(group, child);
                if !can {
                    return (false, reason);
                }
            }
            (true, "all conditions may match".to_string())
        }
        Filter::Or { filters } => {
            if !filters.is_empty() && filters.iter().all(|child| !can_match_group(group, child).0) {
                (false, "all conditions pruned".to_string())
            } else {
                (true, "may match".to_string())
            }
        }
        Filter::Not { .. } => (true, "cannot prune under NOT".to_string()),
        Filter::In { .. } => (true, "IN is not pruned".to_string()),
    }
}

fn int_no_match(op: Op, min: i128, max: i128, value: i128) -> bool {
    match op {
        Op::Eq => value < min || value > max,
        Op::Ne => false,
        Op::Gt => max <= value,
        Op::Ge => max < value,
        Op::Lt => min >= value,
        Op::Le => min > value,
    }
}

fn float_no_match(op: Op, min: f64, max: f64, value: f64) -> bool {
    match op {
        Op::Eq => value < min || value > max,
        Op::Ne => false,
        Op::Gt => max <= value,
        Op::Ge => max < value,
        Op::Lt => min >= value,
        Op::Le => min > value,
    }
}

fn cmp_can_match(
    stats: &Statistics,
    logical: Option<&LogicalType>,
    op: Op,
    literal: &Literal,
) -> Option<bool> {
    let bounds = bounds(stats, logical)?;
    let no_match = match (&bounds, literal) {
        (Bounds::Int(min, max), Literal::Int(value)) => int_no_match(op, *min, *max, *value as i128),
        (Bounds::Int(min, max), Literal::IntString(raw)) => {
            int_no_match(op, *min, *max, raw.parse::<i128>().ok()?)
        }
        (Bounds::Float(min, max), Literal::Float(value)) => float_no_match(op, *min, *max, *value),
        (Bounds::Float(min, max), Literal::Int(value)) => {
            float_no_match(op, *min, *max, *value as f64)
        }
        (Bounds::Float(min, max), Literal::IntString(raw)) => {
            float_no_match(op, *min, *max, raw.parse::<i128>().ok()? as f64)
        }
        (Bounds::Bytes(min, max), Literal::Str(value)) => {
            let value = value.as_bytes();
            match op {
                Op::Eq => value < min.as_slice() || value > max.as_slice(),
                Op::Ne => false,
                Op::Gt => max.as_slice() <= value,
                Op::Ge => max.as_slice() < value,
                Op::Lt => min.as_slice() >= value,
                Op::Le => min.as_slice() > value,
            }
        }
        _ => return None,
    };
    Some(!no_match)
}
