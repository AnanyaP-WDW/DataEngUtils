use std::collections::HashMap;
use std::sync::Arc;

use arrow_array::{new_null_array, ArrayRef, RecordBatch};
use arrow_cast::cast;
use arrow_schema::{Field, Schema, SchemaRef};
use arrow_select::concat::concat_batches;

use crate::csv;
use crate::parquet::write_arrow_batches;
use crate::types::{
    err, ColumnDiff, ConversionOutput, CsvOptions, EngineError, EngineResult, FieldInfo,
    FileSchemaPreview, SchemaMode, SchemaValidationResult,
};

fn schema_previews(
    names: &[String],
    files: &[&[u8]],
    options: &CsvOptions,
) -> EngineResult<Vec<FileSchemaPreview>> {
    names
        .iter()
        .zip(files)
        .map(|(name, bytes)| csv::csv_schema(name, bytes, options))
        .collect()
}

fn compare(ref_fields: &[FieldInfo], cand_fields: &[FieldInfo], cand_path: &str) -> Vec<ColumnDiff> {
    let mut diffs = Vec::new();

    for field in ref_fields {
        match cand_fields.iter().find(|cand| cand.name == field.name) {
            None => diffs.push(ColumnDiff {
                file: cand_path.to_string(),
                column: field.name.clone(),
                issue: "missing".to_string(),
                expected_type: Some(field.dtype.clone()),
                actual_type: None,
            }),
            Some(other) if other.dtype != field.dtype => diffs.push(ColumnDiff {
                file: cand_path.to_string(),
                column: field.name.clone(),
                issue: "type_mismatch".to_string(),
                expected_type: Some(field.dtype.clone()),
                actual_type: Some(other.dtype.clone()),
            }),
            Some(_) => {}
        }
    }

    for field in cand_fields {
        if !ref_fields.iter().any(|reference| reference.name == field.name) {
            diffs.push(ColumnDiff {
                file: cand_path.to_string(),
                column: field.name.clone(),
                issue: "extra".to_string(),
                expected_type: None,
                actual_type: Some(field.dtype.clone()),
            });
        }
    }

    diffs
}

pub fn validate_merge_schemas(
    names: &[String],
    files: &[&[u8]],
    options: &CsvOptions,
) -> EngineResult<SchemaValidationResult> {
    if names.is_empty() {
        return Err(EngineError::new("merge-empty", "At least one CSV file is required"));
    }
    let previews = schema_previews(names, files, options)?;

    let mut diffs = Vec::new();
    let (reference, rest) = previews.split_first().expect("non-empty");
    for candidate in rest {
        diffs.extend(compare(&reference.fields, &candidate.fields, &candidate.path));
    }

    Ok(SchemaValidationResult {
        valid: diffs.is_empty(),
        files: previews,
        diffs,
    })
}

#[allow(clippy::too_many_arguments)]
pub fn merge_csvs(
    names: &[String],
    files: &[&[u8]],
    mode: SchemaMode,
    options: &CsvOptions,
    compression: &str,
    on_progress: &mut dyn FnMut(usize, usize, u64, &str),
) -> EngineResult<ConversionOutput> {
    if names.is_empty() {
        return Err(EngineError::new("merge-empty", "At least one CSV file is required"));
    }

    let mut schemas: Vec<SchemaRef> = Vec::with_capacity(files.len());
    let mut per_file: Vec<Vec<RecordBatch>> = Vec::with_capacity(files.len());
    let mut bytes_read = 0u64;
    for (index, bytes) in files.iter().enumerate() {
        let (schema, batches) = csv::read_batches(bytes, options)?;
        bytes_read += bytes.len() as u64;
        on_progress(index + 1, files.len(), bytes_read, &names[index]);
        schemas.push(schema);
        per_file.push(batches);
    }

    match mode {
        SchemaMode::Strict => {
            let validation = validate_merge_schemas(names, files, options)?;
            if !validation.valid {
                let summary = validation
                    .diffs
                    .iter()
                    .take(5)
                    .map(|diff| format!("{}: {} ({})", diff.file, diff.column, diff.issue))
                    .collect::<Vec<_>>()
                    .join("; ");
                return Err(EngineError::new(
                    "merge-schema-mismatch",
                    format!(
                        "Schema mismatch in strict mode. Fix differences or switch to permissive mode. {summary}"
                    ),
                ));
            }

            let all: Vec<RecordBatch> = per_file.into_iter().flatten().collect();
            let (schema, merged) = concat_or_empty(&schemas[0], all)?;
            let row_count = merged.num_rows();
            let column_count = schema.fields().len();
            let bytes = write_arrow_batches(schema, &[merged], compression)?;
            Ok(ConversionOutput {
                bytes,
                row_count,
                column_count,
            })
        }
        SchemaMode::Permissive => {
            let union = Arc::new(union_schema(&schemas));
            let mut aligned = Vec::new();
            for (schema, batches) in schemas.iter().zip(per_file) {
                for batch in batches {
                    aligned.push(align_batch(&union, schema, &batch)?);
                }
            }
            let (schema, merged) = concat_or_empty(&union, aligned)?;
            let row_count = merged.num_rows();
            let column_count = schema.fields().len();
            let bytes = write_arrow_batches(schema, &[merged], compression)?;
            Ok(ConversionOutput {
                bytes,
                row_count,
                column_count,
            })
        }
    }
}

fn union_schema(schemas: &[SchemaRef]) -> Schema {
    let mut fields: Vec<Field> = Vec::new();
    let mut seen: HashMap<String, usize> = HashMap::new();
    for schema in schemas {
        for field in schema.fields() {
            if !seen.contains_key(field.name()) {
                seen.insert(field.name().clone(), fields.len());
                fields.push(field.as_ref().clone());
            }
        }
    }
    Schema::new(fields)
}

fn align_batch(union: &SchemaRef, source: &SchemaRef, batch: &RecordBatch) -> EngineResult<RecordBatch> {
    let mut columns: Vec<ArrayRef> = Vec::with_capacity(union.fields().len());
    for field in union.fields() {
        match source.index_of(field.name()) {
            Ok(index) => {
                let column = batch.column(index);
                if column.data_type() == field.data_type() {
                    columns.push(column.clone());
                } else {
                    columns.push(
                        cast(column, field.data_type())
                            .map_err(|error| err("merge-cast", error))?,
                    );
                }
            }
            Err(_) => columns.push(new_null_array(field.data_type(), batch.num_rows())),
        }
    }
    RecordBatch::try_new(union.clone(), columns).map_err(|error| err("merge-align", error))
}

/// Concatenate batches, producing a schema-correct empty batch when there are none.
fn concat_or_empty(schema: &SchemaRef, batches: Vec<RecordBatch>) -> EngineResult<(SchemaRef, RecordBatch)> {
    if batches.is_empty() {
        let columns: Vec<ArrayRef> = schema
            .fields()
            .iter()
            .map(|field| new_null_array(field.data_type(), 0))
            .collect();
        let batch = RecordBatch::try_new(schema.clone(), columns)
            .map_err(|error| err("merge-empty-batch", error))?;
        return Ok((schema.clone(), batch));
    }
    let merged = concat_batches(schema, &batches).map_err(|error| err("merge-concat", error))?;
    Ok((schema.clone(), merged))
}
