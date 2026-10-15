use std::io::Cursor;
use std::sync::Arc;

use arrow_array::RecordBatch;
use arrow_csv::reader::{Format, ReaderBuilder};
use arrow_schema::{SchemaRef, Schema};

use crate::format::dtype_label;
use crate::types::{err, CsvOptions, EngineResult, FieldInfo, FileSchemaPreview};

/// First non-empty line at/after `skip_rows`, counting delimiter candidates.
/// Mirrors the previous Polars heuristic (first candidate wins on ties).
pub fn detect_delimiter(bytes: &[u8], skip_rows: usize) -> u8 {
    const CANDIDATES: [u8; 4] = *b",;\t|";
    for line in bytes.split(|&byte| byte == b'\n').skip(skip_rows) {
        let trimmed = trim_ascii(line);
        if trimmed.is_empty() {
            continue;
        }
        let mut best = b',';
        let mut best_count = 0usize;
        for &candidate in &CANDIDATES {
            let count = trimmed.iter().filter(|&&byte| byte == candidate).count();
            if count > best_count {
                best_count = count;
                best = candidate;
            }
        }
        return best;
    }
    b','
}

fn trim_ascii(bytes: &[u8]) -> &[u8] {
    let start = bytes
        .iter()
        .position(|b| !b.is_ascii_whitespace())
        .unwrap_or(bytes.len());
    let end = bytes
        .iter()
        .rposition(|b| !b.is_ascii_whitespace())
        .map(|i| i + 1)
        .unwrap_or(start);
    &bytes[start..end]
}

pub fn parse_delimiter(value: &str) -> u8 {
    match value {
        "\t" | "tab" => b'\t',
        "|" | "pipe" => b'|',
        ";" | "semicolon" => b';',
        _ => b',',
    }
}

/// `None`/`""`/`"auto"` auto-detects; anything else is honored.
pub fn resolve_delimiter(option: &Option<String>, bytes: &[u8], skip_rows: usize) -> u8 {
    match option.as_deref() {
        None | Some("") | Some("auto") => detect_delimiter(bytes, skip_rows),
        Some(explicit) => parse_delimiter(explicit),
    }
}

/// Drop the first `skip_rows` physical lines (the CSV preamble).
pub fn slice_after_rows(bytes: &[u8], skip_rows: usize) -> &[u8] {
    if skip_rows == 0 {
        return bytes;
    }
    let mut seen = 0usize;
    for (index, &byte) in bytes.iter().enumerate() {
        if byte == b'\n' {
            seen += 1;
            if seen == skip_rows {
                return &bytes[index + 1..];
            }
        }
    }
    &bytes[bytes.len()..]
}

pub fn infer_schema(bytes: &[u8], options: &CsvOptions) -> EngineResult<(SchemaRef, u8)> {
    let delimiter = resolve_delimiter(&options.delimiter, bytes, options.skip_rows);
    let sliced = slice_after_rows(bytes, options.skip_rows);
    let format = Format::default()
        .with_header(options.has_header)
        .with_delimiter(delimiter);
    let (schema, _) = format
        .infer_schema(Cursor::new(sliced), None)
        .map_err(|error| err("csv-schema", error))?;
    Ok((Arc::new(schema), delimiter))
}

pub fn read_batches(bytes: &[u8], options: &CsvOptions) -> EngineResult<(SchemaRef, Vec<RecordBatch>)> {
    let (schema, delimiter) = infer_schema(bytes, options)?;
    let reader = ReaderBuilder::new(schema.clone())
        .with_header(options.has_header)
        .with_delimiter(delimiter)
        .build(Cursor::new(slice_after_rows(bytes, options.skip_rows)))
        .map_err(|error| err("csv-read", error))?;

    let batches = reader
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| err("csv-read", error))?;
    Ok((schema, batches))
}

pub fn schema_preview(name: &str, schema: &Schema) -> FileSchemaPreview {
    FileSchemaPreview {
        path: name.to_string(),
        fields: schema
            .fields()
            .iter()
            .map(|field| FieldInfo {
                name: field.name().clone(),
                dtype: dtype_label(field.data_type()),
                // The UI treats inferred CSV columns as nullable; keep that contract.
                nullable: true,
            })
            .collect(),
    }
}

pub fn csv_schema(name: &str, bytes: &[u8], options: &CsvOptions) -> EngineResult<FileSchemaPreview> {
    let (schema, _) = infer_schema(bytes, options)?;
    Ok(schema_preview(name, &schema))
}
