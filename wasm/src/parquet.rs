use std::collections::BTreeSet;

use arrow_array::RecordBatch;
use arrow_csv::WriterBuilder;
use arrow_schema::{DataType, Field, Schema, SchemaRef};
use bytes::Bytes;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use parquet::arrow::ArrowWriter;
use parquet::file::properties::WriterProperties;

use crate::csv;
use crate::format::{
    compression_label, dtype_label, format_cell, parse_compression, stats_min_max,
    stats_null_count,
};
use crate::types::{
    err, CsvToParquetOptions, EngineError, EngineResult, FileSchemaPreview, FieldInfo,
    KeyValueInfo, ParquetColumnStats, ParquetInspectResult, ParquetRowGroupInfo,
    ParquetToCsvOptions, PreviewTable, ConversionOutput,
};

pub const PREVIEW_ROWS: usize = 50;

/// A tiny, hostile Parquet file can declare gigabytes of uncompressed row
/// groups. Refuse before arrow allocates them.
pub const MAX_DECODED_BYTES: i64 = 1024 * 1024 * 1024;

pub(crate) fn reader_builder(bytes: &[u8]) -> EngineResult<ParquetRecordBatchReaderBuilder<Bytes>> {
    ParquetRecordBatchReaderBuilder::try_new(Bytes::copy_from_slice(bytes))
        .map_err(|error| err("parquet-open", error))
}

pub(crate) fn ensure_decode_budget(
    metadata: &parquet::file::metadata::ParquetMetaData,
) -> EngineResult<()> {
    if exceeds_budget(
        metadata
            .row_groups()
            .iter()
            .map(|group| group.total_byte_size()),
        MAX_DECODED_BYTES,
    ) {
        return Err(EngineError::new(
            "parquet-too-large",
            "This file expands to more than 1 GB of uncompressed data; refusing to decode it in the browser.",
        ));
    }
    Ok(())
}

/// Check only the prefix of row groups needed to read `row_limit` rows, so
/// well-chunked multi-GB files can still be previewed/sampled while hostile
/// single-row-group zip bombs are rejected before Arrow allocates.
pub(crate) fn ensure_decode_budget_for_limit(
    metadata: &parquet::file::metadata::ParquetMetaData,
    row_limit: usize,
) -> EngineResult<()> {
    let groups = metadata
        .row_groups()
        .iter()
        .map(|group| (group.num_rows().max(0) as usize, group.total_byte_size()));
    if exceeds_budget_for_limit(groups, row_limit, MAX_DECODED_BYTES) {
        return Err(EngineError::new(
            "parquet-too-large",
            "This file expands to more than 1 GB of uncompressed data; refusing to decode it in the browser.",
        ));
    }
    Ok(())
}

fn exceeds_budget_for_limit<I: Iterator<Item = (usize, i64)>>(
    groups: I,
    row_limit: usize,
    budget: i64,
) -> bool {
    if row_limit == 0 {
        return false;
    }
    let mut rows_needed = row_limit;
    let mut total: i64 = 0;
    for (rows, size) in groups {
        if size > 0 {
            total = total.saturating_add(size);
            if total > budget {
                return true;
            }
        }
        if rows >= rows_needed {
            break;
        }
        rows_needed -= rows;
    }
    false
}

fn exceeds_budget<I: Iterator<Item = i64>>(sizes: I, budget: i64) -> bool {
    let mut total: i64 = 0;
    for size in sizes {
        if size > 0 {
            total = total.saturating_add(size);
            if total > budget {
                return true;
            }
        }
    }
    false
}

pub(crate) fn fields_from_schema(schema: &Schema) -> Vec<FieldInfo> {
    schema
        .fields()
        .iter()
        .map(|field| FieldInfo {
            name: field.name().clone(),
            dtype: dtype_label(field.data_type()),
            // The UI treats parquet columns as nullable; keep that contract.
            nullable: true,
        })
        .collect()
}

pub fn parquet_schema(name: &str, bytes: &[u8]) -> EngineResult<FileSchemaPreview> {
    let builder = reader_builder(bytes)?;
    Ok(FileSchemaPreview {
        path: name.to_string(),
        fields: fields_from_schema(builder.schema()),
    })
}

pub fn inspect_parquet(name: &str, bytes: &[u8]) -> EngineResult<ParquetInspectResult> {
    let builder = reader_builder(bytes)?;
    ensure_decode_budget(builder.metadata())?;
    let metadata = builder.metadata().clone();
    let schema = builder.schema().clone();
    let fields = fields_from_schema(&schema);

    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    let columns: Vec<String> = fields.iter().map(|field| field.name.clone()).collect();
    let mut rows: Vec<Vec<String>> = Vec::new();
    for batch in reader {
        let batch = batch.map_err(|error| err("parquet-read", error))?;
        for row in 0..batch.num_rows() {
            if rows.len() >= PREVIEW_ROWS {
                break;
            }
            rows.push(
                (0..batch.num_columns())
                    .map(|column| format_cell(batch.column(column).as_ref(), row))
                    .collect(),
            );
        }
        if rows.len() >= PREVIEW_ROWS {
            break;
        }
    }

    let row_groups = metadata
        .row_groups()
        .iter()
        .enumerate()
        .map(|(index, group)| ParquetRowGroupInfo {
            index,
            row_count: group.num_rows() as usize,
            compressed_size_bytes: group.compressed_size() as usize,
            uncompressed_size_bytes: group.total_byte_size() as usize,
        })
        .collect::<Vec<_>>();

    let column_stats = fields
        .iter()
        .map(|field| column_stats(&metadata, field))
        .collect::<Vec<_>>();

    let key_value_metadata = metadata
        .file_metadata()
        .key_value_metadata()
        .map(|items| {
            items
                .iter()
                .map(|item| KeyValueInfo {
                    key: item.key.clone(),
                    value: item.value.clone(),
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(ParquetInspectResult {
        path: name.to_string(),
        file_size_bytes: bytes.len() as u64,
        row_count: metadata.file_metadata().num_rows() as usize,
        row_group_count: metadata.row_groups().len(),
        created_by: metadata.file_metadata().created_by().map(str::to_string),
        key_value_metadata,
        fields,
        row_groups,
        column_stats,
        preview: PreviewTable { columns, rows },
    })
}

fn column_stats(
    metadata: &parquet::file::metadata::ParquetMetaData,
    field: &FieldInfo,
) -> ParquetColumnStats {
    let mut null_count = 0i64;
    let mut saw_null_count = false;
    let mut min: Option<String> = None;
    let mut max: Option<String> = None;
    let mut compression = BTreeSet::new();

    for group in metadata.row_groups() {
        for chunk in group.columns() {
            let is_field = chunk
                .column_path()
                .parts()
                .first()
                .map(String::as_str)
                == Some(field.name.as_str());
            if !is_field {
                continue;
            }
            compression.insert(compression_label(chunk.compression()));
            if let Some(stats) = chunk.statistics() {
                if let Some(count) = stats_null_count(stats) {
                    null_count += count as i64;
                    saw_null_count = true;
                }
                let (chunk_min, chunk_max) =
                    stats_min_max(stats, chunk.column_descr().logical_type_ref());
                if min.is_none() {
                    min = chunk_min;
                }
                if max.is_none() {
                    max = chunk_max;
                }
            }
        }
    }

    ParquetColumnStats {
        name: field.name.clone(),
        null_count: saw_null_count.then_some(null_count),
        min,
        max,
        compression: compression.into_iter().collect(),
    }
}

pub fn is_nested_dtype(dtype: &DataType) -> bool {
    matches!(
        dtype,
        DataType::List(_)
            | DataType::LargeList(_)
            | DataType::ListView(_)
            | DataType::FixedSizeList(..)
            | DataType::Struct(_)
            | DataType::Map(..)
    )
}

pub fn parquet_to_csv(
    bytes: &[u8],
    options: &ParquetToCsvOptions,
) -> EngineResult<ConversionOutput> {
    let builder = reader_builder(bytes)?;
    ensure_decode_budget(builder.metadata())?;
    let schema = builder.schema().clone();
    let reader = builder.build().map_err(|error| err("parquet-read", error))?;
    let all: Vec<RecordBatch> = reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("parquet-read", error))?;

    let (out_schema, batches) = if options.select_columns.is_empty() {
        (schema, all)
    } else {
        project(&schema, all, &options.select_columns)?
    };

    let nested: Vec<String> = out_schema
        .fields()
        .iter()
        .filter(|field| is_nested_dtype(field.data_type()))
        .map(|field| field.name().clone())
        .collect();
    if !nested.is_empty() {
        return Err(EngineError::new(
            "csv-nested",
            format!(
                "CSV export does not support nested columns ({}). Deselect them in the schema preview and convert again.",
                nested.join(", ")
            ),
        ));
    }

    let total_rows: usize = batches.iter().map(RecordBatch::num_rows).sum();
    let effective_rows = options.row_limit.map_or(total_rows, |limit| limit.min(total_rows));
    let batches = apply_limit(batches, effective_rows);

    let mut buffer = Vec::new();
    {
        let mut writer = WriterBuilder::new()
            .with_delimiter(csv::parse_delimiter(&options.delimiter))
            .build(&mut buffer);
        for batch in &batches {
            writer
                .write(batch)
                .map_err(|error| err("csv-write", error))?;
        }
    }

    Ok(ConversionOutput {
        bytes: buffer,
        row_count: effective_rows,
        column_count: out_schema.fields().len(),
    })
}

pub(crate) fn project(
    schema: &SchemaRef,
    batches: Vec<RecordBatch>,
    select: &[String],
) -> EngineResult<(SchemaRef, Vec<RecordBatch>)> {
    let mut indices = Vec::with_capacity(select.len());
    let mut fields: Vec<Field> = Vec::with_capacity(select.len());
    for name in select {
        let index = schema.index_of(name).map_err(|_| {
            EngineError::new("parquet-column", format!("Column \"{name}\" not found in the file."))
        })?;
        indices.push(index);
        fields.push(schema.field(index).clone());
    }

    let projected_schema: SchemaRef = std::sync::Arc::new(Schema::new(fields));
    let projected = batches
        .iter()
        .map(|batch| batch.project(&indices).map_err(|error| err("parquet-project", error)))
        .collect::<Result<Vec<_>, _>>()?;
    Ok((projected_schema, projected))
}

fn apply_limit(batches: Vec<RecordBatch>, limit: usize) -> Vec<RecordBatch> {
    let mut out = Vec::new();
    let mut remaining = limit;
    for batch in batches {
        if remaining == 0 {
            break;
        }
        if batch.num_rows() <= remaining {
            remaining -= batch.num_rows();
            out.push(batch);
        } else {
            out.push(batch.slice(0, remaining));
            remaining = 0;
        }
    }
    out
}

pub fn csv_to_parquet(bytes: &[u8], options: &CsvToParquetOptions) -> EngineResult<ConversionOutput> {
    let (schema, batches) = csv::read_batches(bytes, &options.csv)?;
    let properties = WriterProperties::builder()
        .set_compression(parse_compression(&options.compression))
        .build();

    let mut buffer = Vec::new();
    {
        let mut writer = ArrowWriter::try_new(&mut buffer, schema.clone(), Some(properties))
            .map_err(|error| err("parquet-write", error))?;
        for batch in &batches {
            writer
                .write(batch)
                .map_err(|error| err("parquet-write", error))?;
        }
        writer.close().map_err(|error| err("parquet-write", error))?;
    }

    let row_count = batches.iter().map(RecordBatch::num_rows).sum();
    Ok(ConversionOutput {
        bytes: buffer,
        row_count,
        column_count: schema.fields().len(),
    })
}

pub fn write_arrow_batches(
    schema: SchemaRef,
    batches: &[RecordBatch],
    compression: &str,
) -> EngineResult<Vec<u8>> {
    let properties = WriterProperties::builder()
        .set_compression(parse_compression(compression))
        .build();
    let mut buffer = Vec::new();
    {
        let mut writer = ArrowWriter::try_new(&mut buffer, schema, Some(properties))
            .map_err(|error| err("parquet-write", error))?;
        for batch in batches {
            writer
                .write(batch)
                .map_err(|error| err("parquet-write", error))?;
        }
        writer.close().map_err(|error| err("parquet-write", error))?;
    }
    Ok(buffer)
}

#[cfg(test)]
mod tests {
    use super::{exceeds_budget, exceeds_budget_for_limit};

    #[test]
    fn decode_budget_adds_every_row_group() {
        assert!(!exceeds_budget([10, 10].into_iter(), 20));
        assert!(exceeds_budget([10, 11].into_iter(), 20));
        assert!(exceeds_budget([i64::MAX, 1].into_iter(), 20));
        assert!(!exceeds_budget([].into_iter(), 20));
        assert!(!exceeds_budget([-5, 10].into_iter(), 10));
    }

    #[test]
    fn decode_budget_for_limit_only_counts_needed_row_groups() {
        // 3 groups of (100 rows, 10 bytes): total 30 > budget 20,
        // but reading 50 rows only touches group 0 (10 <= 20).
        assert!(!exceeds_budget_for_limit([(100, 10), (100, 10), (100, 10)].into_iter(), 50, 20));
        // Reading 250 rows touches all 3 groups (30 > 20).
        assert!(exceeds_budget_for_limit([(100, 10), (100, 10), (100, 10)].into_iter(), 250, 20));
        // Hostile single row group exceeding budget is still rejected even for 1 row.
        assert!(exceeds_budget_for_limit([(10, 25)].into_iter(), 1, 20));
    }
}
