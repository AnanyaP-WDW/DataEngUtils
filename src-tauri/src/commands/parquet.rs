use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;

use apache_avro::{schema::Schema as AvroSchema, types::Value as AvroValue, Reader as AvroReader};
use polars::prelude::*;
use polars_parquet::parquet::{
    read::read_metadata,
    statistics::Statistics as ParquetStatistics,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct FieldInfo {
    pub name: String,
    pub dtype: String,
    pub nullable: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct FileSchemaPreview {
    pub path: String,
    pub fields: Vec<FieldInfo>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ColumnDiff {
    pub file: String,
    pub column: String,
    pub issue: String,
    pub expected_type: Option<String>,
    pub actual_type: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SchemaValidationResult {
    pub valid: bool,
    pub files: Vec<FileSchemaPreview>,
    pub diffs: Vec<ColumnDiff>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConversionResult {
    pub output_path: String,
    pub row_count: usize,
    pub column_count: usize,
    pub input_size_bytes: u64,
    pub output_size_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct MergeProgressPayload {
    pub files_done: usize,
    pub files_total: usize,
    pub bytes_read: u64,
    pub current_file: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PreviewTable {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct KeyValueInfo {
    pub key: String,
    pub value: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ParquetRowGroupInfo {
    pub index: usize,
    pub row_count: usize,
    pub compressed_size_bytes: usize,
    pub uncompressed_size_bytes: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct ParquetColumnStats {
    pub name: String,
    pub null_count: Option<i64>,
    pub min: Option<String>,
    pub max: Option<String>,
    pub compression: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ParquetInspectResult {
    pub path: String,
    pub file_size_bytes: u64,
    pub row_count: usize,
    pub row_group_count: usize,
    pub created_by: Option<String>,
    pub key_value_metadata: Vec<KeyValueInfo>,
    pub fields: Vec<FieldInfo>,
    pub row_groups: Vec<ParquetRowGroupInfo>,
    pub column_stats: Vec<ParquetColumnStats>,
    pub preview: PreviewTable,
}

#[derive(Debug, Clone, Serialize)]
pub struct AvroInspectResult {
    pub path: String,
    pub file_size_bytes: u64,
    pub record_count: usize,
    pub schema_json: String,
    pub fields: Vec<FieldInfo>,
    pub user_metadata: Vec<KeyValueInfo>,
    pub preview: PreviewTable,
}

#[derive(Debug, Clone, Copy)]
enum SchemaMode {
    Strict,
    Permissive,
}

fn map_err<E: std::fmt::Display>(error: E) -> String {
    let msg = error.to_string();
    crate::dev_log::error("parquet", &msg);
    msg
}

fn parse_compression(value: &str) -> ParquetCompression {
    match value.to_lowercase().as_str() {
        "snappy" => ParquetCompression::Snappy,
        "gzip" => ParquetCompression::Gzip(None),
        "zstd" => ParquetCompression::Zstd(None),
        "none" | "uncompressed" => ParquetCompression::Uncompressed,
        _ => ParquetCompression::Snappy,
    }
}

fn parse_schema_mode(value: &str) -> SchemaMode {
    match value.to_lowercase().as_str() {
        "permissive" => SchemaMode::Permissive,
        _ => SchemaMode::Strict,
    }
}

fn parse_delimiter(value: &str) -> u8 {
    match value {
        "\t" | "tab" => b'\t',
        "|" | "pipe" => b'|',
        ";" | "semicolon" => b';',
        _ => b',',
    }
}

/// Detect the most likely CSV delimiter by inspecting the first non-empty line
/// at or after `skip_rows`. Reads line-by-line so multi-GB files stay cheap.
fn detect_delimiter(path: &str, skip_rows: usize) -> u8 {
    const CANDIDATES: [u8; 4] = *b",;\t|";
    let file = match fs::File::open(path) {
        Ok(file) => file,
        Err(_) => return b',',
    };

    for line in BufReader::new(file).lines().skip(skip_rows) {
        let line = match line {
            Ok(line) => line,
            Err(_) => continue,
        };
        if line.trim().is_empty() {
            continue;
        }

        let mut best = b',';
        let mut best_count = 0usize;
        for &candidate in &CANDIDATES {
            let count = line.bytes().filter(|&byte| byte == candidate).count();
            if count > best_count {
                best_count = count;
                best = candidate;
            }
        }
        return best;
    }

    b','
}

/// Resolve the read delimiter: `None`/empty/`"auto"` triggers auto-detection,
/// otherwise the explicit choice is honored.
fn resolve_csv_delimiter(value: &Option<String>, path: &str, skip_rows: usize) -> u8 {
    match value.as_deref() {
        None | Some("") | Some("auto") => detect_delimiter(path, skip_rows),
        Some(explicit) => parse_delimiter(explicit),
    }
}

fn file_size(path: &str) -> Result<u64, String> {
    fs::metadata(path)
        .map(|meta| meta.len())
        .map_err(map_err)
}

/// Nested dtypes (List/Array/Struct) cannot be serialized to flat CSV. Detect them by
/// their display form so the check holds regardless of which Polars dtype features are on.
fn is_nested_dtype(dtype: &DataType) -> bool {
    let rendered = format!("{dtype}").to_lowercase();
    rendered.starts_with("list")
        || rendered.starts_with("array")
        || rendered.starts_with("struct")
}

fn field_info_from_schema(schema: &Schema) -> Vec<FieldInfo> {
    schema
        .iter_fields()
        .map(|field| FieldInfo {
            name: field.name().to_string(),
            dtype: format!("{}", field.dtype()),
            nullable: true,
        })
        .collect()
}

fn preview_table_from_df(df: &DataFrame, limit: usize) -> PreviewTable {
    let columns = df
        .get_columns()
        .iter()
        .map(|column| column.name().to_string())
        .collect::<Vec<_>>();
    let height = df.height().min(limit);
    let rows = (0..height)
        .map(|row_idx| {
            df.get_columns()
                .iter()
                .map(|column| match column.get(row_idx) {
                    Ok(value) => format!("{value}"),
                    Err(_) => "<error>".to_string(),
                })
                .collect::<Vec<_>>()
        })
        .collect::<Vec<_>>();

    PreviewTable { columns, rows }
}

fn format_bytes_for_stats(bytes: &[u8]) -> String {
    match std::str::from_utf8(bytes) {
        Ok(value) => value.to_string(),
        Err(_) => bytes
            .iter()
            .take(32)
            .map(|byte| format!("{byte:02x}"))
            .collect::<Vec<_>>()
            .join(""),
    }
}

fn parquet_stats_values(stats: &ParquetStatistics) -> (Option<String>, Option<String>) {
    match stats {
        ParquetStatistics::Binary(stats) => (
            stats.min_value.as_deref().map(format_bytes_for_stats),
            stats.max_value.as_deref().map(format_bytes_for_stats),
        ),
        ParquetStatistics::Boolean(stats) => (
            stats.min_value.map(|value| value.to_string()),
            stats.max_value.map(|value| value.to_string()),
        ),
        ParquetStatistics::FixedLen(stats) => (
            stats.min_value.as_deref().map(format_bytes_for_stats),
            stats.max_value.as_deref().map(format_bytes_for_stats),
        ),
        ParquetStatistics::Int32(stats) => (
            stats.min_value.map(|value| value.to_string()),
            stats.max_value.map(|value| value.to_string()),
        ),
        ParquetStatistics::Int64(stats) => (
            stats.min_value.map(|value| value.to_string()),
            stats.max_value.map(|value| value.to_string()),
        ),
        ParquetStatistics::Int96(stats) => (
            stats.min_value.map(|value| format!("{value:?}")),
            stats.max_value.map(|value| format!("{value:?}")),
        ),
        ParquetStatistics::Float(stats) => (
            stats.min_value.map(|value| value.to_string()),
            stats.max_value.map(|value| value.to_string()),
        ),
        ParquetStatistics::Double(stats) => (
            stats.min_value.map(|value| value.to_string()),
            stats.max_value.map(|value| value.to_string()),
        ),
    }
}

fn avro_schema_label(schema: &AvroSchema) -> String {
    match schema {
        AvroSchema::Null => "null".to_string(),
        AvroSchema::Boolean => "boolean".to_string(),
        AvroSchema::Int => "int".to_string(),
        AvroSchema::Long => "long".to_string(),
        AvroSchema::Float => "float".to_string(),
        AvroSchema::Double => "double".to_string(),
        AvroSchema::Bytes => "bytes".to_string(),
        AvroSchema::String => "string".to_string(),
        AvroSchema::Array(_) => "array".to_string(),
        AvroSchema::Map(_) => "map".to_string(),
        AvroSchema::Union(union) => union
            .variants()
            .iter()
            .map(avro_schema_label)
            .collect::<Vec<_>>()
            .join(" | "),
        AvroSchema::Record(record) => format!("record {}", record.name.fullname(None)),
        AvroSchema::Enum(record) => format!("enum {}", record.name.fullname(None)),
        AvroSchema::Fixed(record) => format!("fixed {}", record.name.fullname(None)),
        AvroSchema::Decimal(_) => "decimal".to_string(),
        AvroSchema::BigDecimal => "bigdecimal".to_string(),
        AvroSchema::Uuid => "uuid".to_string(),
        AvroSchema::Date => "date".to_string(),
        AvroSchema::TimeMillis => "time-millis".to_string(),
        AvroSchema::TimeMicros => "time-micros".to_string(),
        AvroSchema::TimestampMillis => "timestamp-millis".to_string(),
        AvroSchema::TimestampMicros => "timestamp-micros".to_string(),
        AvroSchema::TimestampNanos => "timestamp-nanos".to_string(),
        AvroSchema::LocalTimestampMillis => "local-timestamp-millis".to_string(),
        AvroSchema::LocalTimestampMicros => "local-timestamp-micros".to_string(),
        AvroSchema::LocalTimestampNanos => "local-timestamp-nanos".to_string(),
        AvroSchema::Duration => "duration".to_string(),
        AvroSchema::Ref { name } => format!("ref {}", name.fullname(None)),
    }
}

fn avro_field_info(schema: &AvroSchema) -> Vec<FieldInfo> {
    match schema {
        AvroSchema::Record(record) => record
            .fields
            .iter()
            .map(|field| FieldInfo {
                name: field.name.clone(),
                dtype: avro_schema_label(&field.schema),
                nullable: field.is_nullable(),
            })
            .collect(),
        _ => vec![FieldInfo {
            name: "value".to_string(),
            dtype: avro_schema_label(schema),
            nullable: matches!(schema, AvroSchema::Null),
        }],
    }
}

fn avro_value_to_row(value: AvroValue, columns: &[String]) -> Vec<String> {
    match value {
        AvroValue::Record(fields) => {
            let values = fields
                .into_iter()
                .collect::<BTreeMap<String, AvroValue>>();
            columns
                .iter()
                .map(|column| {
                    values
                        .get(column)
                        .cloned()
                        .and_then(|value| serde_json::Value::try_from(value).ok())
                        .map(|value| value.to_string())
                        .unwrap_or_default()
                })
                .collect()
        }
        other => vec![serde_json::Value::try_from(other)
            .map(|value| value.to_string())
            .unwrap_or_else(|_| "<unrepresentable>".to_string())],
    }
}

fn csv_lazy(
    path: &str,
    has_header: bool,
    separator: u8,
    skip_rows: usize,
) -> Result<LazyFrame, String> {
    LazyCsvReader::new(path)
        .with_has_header(has_header)
        .with_separator(separator)
        .with_skip_rows(skip_rows)
        .finish()
        .map_err(map_err)
}

fn csv_schema(
    path: &str,
    has_header: bool,
    separator: u8,
    skip_rows: usize,
) -> Result<SchemaRef, String> {
    let mut lf = csv_lazy(path, has_header, separator, skip_rows)?;
    lf.collect_schema().map_err(map_err)
}

fn parquet_schema(path: &str) -> Result<SchemaRef, String> {
    let mut lf =
        LazyFrame::scan_parquet(path, ScanArgsParquet::default()).map_err(map_err)?;
    lf.collect_schema().map_err(map_err)
}

fn parquet_row_count(path: &str) -> Result<usize, String> {
    let lf = LazyFrame::scan_parquet(path, ScanArgsParquet::default()).map_err(map_err)?;
    let df = lf
        .select([len().alias("rows")])
        .collect()
        .map_err(map_err)?;
    Ok(df
        .column("rows")
        .map_err(map_err)?
        .u32()
        .map_err(map_err)?
        .get(0)
        .unwrap_or(0) as usize)
}

fn parquet_write_options(compression: &str) -> ParquetWriteOptions {
    ParquetWriteOptions {
        compression: parse_compression(compression),
        ..Default::default()
    }
}

fn emit_merge_progress<R: tauri::Runtime>(
    app: &AppHandle<R>,
    files_done: usize,
    files_total: usize,
    bytes_read: u64,
    current_file: &str,
) {
    let _ = app.emit(
        "merge_progress",
        MergeProgressPayload {
            files_done,
            files_total,
            bytes_read,
            current_file: current_file.to_string(),
        },
    );
}

fn compare_schemas(
    reference: &Schema,
    reference_path: &str,
    candidate: &Schema,
    candidate_path: &str,
) -> Vec<ColumnDiff> {
    let mut diffs = Vec::new();

    for field in reference.iter_fields() {
        let name = field.name();
        match candidate.get_field(name) {
            None => diffs.push(ColumnDiff {
                file: candidate_path.to_string(),
                column: name.to_string(),
                issue: "missing".to_string(),
                expected_type: Some(format!("{}", field.dtype())),
                actual_type: None,
            }),
            Some(other_field) => {
                if other_field.dtype() != field.dtype() {
                    diffs.push(ColumnDiff {
                        file: candidate_path.to_string(),
                        column: name.to_string(),
                        issue: "type_mismatch".to_string(),
                        expected_type: Some(format!("{}", field.dtype())),
                        actual_type: Some(format!("{}", other_field.dtype())),
                    });
                }
            }
        }
    }

    for field in candidate.iter_fields() {
        let name = field.name();
        if reference.get_field(name).is_none() {
            diffs.push(ColumnDiff {
                file: candidate_path.to_string(),
                column: name.to_string(),
                issue: "extra".to_string(),
                expected_type: None,
                actual_type: Some(format!("{}", field.dtype())),
            });
        }
    }

    // Keep reference path in diffs for clarity when the first file is the baseline.
    let _ = reference_path;
    diffs
}

fn default_output_path(input_path: &str, extension: &str) -> Result<String, String> {
    let path = PathBuf::from(input_path);
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .ok_or_else(|| "Invalid input file name".to_string())?;
    let parent = path
        .parent()
        .ok_or_else(|| "Invalid input file path".to_string())?;
    Ok(parent.join(format!("{stem}.{extension}")).to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn preview_csv_schema(
    file_path: String,
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: Option<usize>,
) -> Result<FileSchemaPreview, String> {
    let skip_rows = skip_rows.unwrap_or(0);
    let separator = resolve_csv_delimiter(&delimiter, &file_path, skip_rows);
    crate::dev_log::info(
        "preview_csv_schema",
        &format!(
            "start file={file_path} has_header={has_header} delimiter={delimiter:?} skip_rows={skip_rows} detected_sep={separator}"
        ),
    );
    let schema = csv_schema(&file_path, has_header, separator, skip_rows)?;
    let fields = field_info_from_schema(schema.as_ref());
    crate::dev_log::info(
        "preview_csv_schema",
        &format!("ok columns={} file={file_path}", fields.len()),
    );
    Ok(FileSchemaPreview {
        path: file_path,
        fields,
    })
}

#[tauri::command]
pub async fn preview_parquet_schema(file_path: String) -> Result<FileSchemaPreview, String> {
    crate::dev_log::info("preview_parquet_schema", &format!("start file={file_path}"));
    let schema = parquet_schema(&file_path)?;
    let fields = field_info_from_schema(schema.as_ref());
    crate::dev_log::info(
        "preview_parquet_schema",
        &format!("ok columns={} file={file_path}", fields.len()),
    );
    Ok(FileSchemaPreview {
        path: file_path,
        fields,
    })
}

#[tauri::command]
pub async fn inspect_parquet(file_path: String) -> Result<ParquetInspectResult, String> {
    crate::dev_log::info("inspect_parquet", &format!("start file={file_path}"));

    let file_size_bytes = file_size(&file_path)?;
    let schema = parquet_schema(&file_path)?;
    let fields = field_info_from_schema(schema.as_ref());

    let mut file = fs::File::open(&file_path).map_err(map_err)?;
    let metadata = read_metadata(&mut file).map_err(map_err)?;

    let preview_df = LazyFrame::scan_parquet(&file_path, ScanArgsParquet::default())
        .map_err(map_err)?
        .limit(50)
        .collect()
        .map_err(map_err)?;
    let preview = preview_table_from_df(&preview_df, 50);

    let row_groups = metadata
        .row_groups
        .iter()
        .enumerate()
        .map(|(index, row_group)| ParquetRowGroupInfo {
            index,
            row_count: row_group.num_rows(),
            compressed_size_bytes: row_group.compressed_size(),
            uncompressed_size_bytes: row_group.total_byte_size(),
        })
        .collect::<Vec<_>>();

    let column_stats = fields
        .iter()
        .map(|field| {
            let mut null_count = 0i64;
            let mut saw_null_count = false;
            let mut min = None;
            let mut max = None;
            let mut compression = BTreeSet::new();

            for row_group in &metadata.row_groups {
                let Some(chunks) = row_group.columns_under_root_iter(&field.name) else {
                    continue;
                };

                for chunk in chunks {
                    compression.insert(format!("{:?}", chunk.compression()));
                    if let Some(stats_result) = chunk.statistics() {
                        match stats_result {
                            Ok(stats) => {
                                if let Some(count) = stats.null_count() {
                                    null_count += count;
                                    saw_null_count = true;
                                }
                                let (chunk_min, chunk_max) = parquet_stats_values(&stats);
                                if min.is_none() {
                                    min = chunk_min;
                                }
                                if max.is_none() {
                                    max = chunk_max;
                                }
                            }
                            Err(error) => {
                                crate::dev_log::warn(
                                    "inspect_parquet",
                                    &format!(
                                        "failed to decode stats column={} error={error}",
                                        field.name
                                    ),
                                );
                            }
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
        })
        .collect::<Vec<_>>();

    let key_value_metadata = metadata
        .key_value_metadata
        .unwrap_or_default()
        .into_iter()
        .map(|item| KeyValueInfo {
            key: item.key,
            value: item.value,
        })
        .collect::<Vec<_>>();

    crate::dev_log::info(
        "inspect_parquet",
        &format!(
            "ok rows={} row_groups={} cols={} file={file_path}",
            metadata.num_rows,
            row_groups.len(),
            fields.len()
        ),
    );

    Ok(ParquetInspectResult {
        path: file_path,
        file_size_bytes,
        row_count: metadata.num_rows,
        row_group_count: row_groups.len(),
        created_by: metadata.created_by,
        key_value_metadata,
        fields,
        row_groups,
        column_stats,
        preview,
    })
}

#[tauri::command]
pub async fn inspect_avro(file_path: String) -> Result<AvroInspectResult, String> {
    crate::dev_log::info("inspect_avro", &format!("start file={file_path}"));

    let file_size_bytes = file_size(&file_path)?;
    let file = fs::File::open(&file_path).map_err(map_err)?;
    let reader = AvroReader::new(file).map_err(map_err)?;

    let schema_json = serde_json::to_string_pretty(reader.writer_schema()).map_err(map_err)?;
    let fields = avro_field_info(reader.writer_schema());
    let columns = fields
        .iter()
        .map(|field| field.name.clone())
        .collect::<Vec<_>>();
    let user_metadata = reader
        .user_metadata()
        .iter()
        .map(|(key, value)| KeyValueInfo {
            key: key.clone(),
            value: Some(String::from_utf8_lossy(value).to_string()),
        })
        .collect::<Vec<_>>();

    let mut record_count = 0usize;
    let mut rows = Vec::new();
    for value in reader {
        let value = value.map_err(map_err)?;
        if rows.len() < 50 {
            rows.push(avro_value_to_row(value.clone(), &columns));
        }
        record_count += 1;
    }

    crate::dev_log::info(
        "inspect_avro",
        &format!(
            "ok records={record_count} cols={} preview_rows={} file={file_path}",
            columns.len(),
            rows.len()
        ),
    );

    Ok(AvroInspectResult {
        path: file_path,
        file_size_bytes,
        record_count,
        schema_json,
        fields,
        user_metadata,
        preview: PreviewTable { columns, rows },
    })
}

#[tauri::command]
pub async fn validate_merge_schemas(
    input_paths: Vec<String>,
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: Option<usize>,
) -> Result<SchemaValidationResult, String> {
    if input_paths.is_empty() {
        let msg = "At least one CSV file is required".to_string();
        crate::dev_log::error("validate_merge_schemas", &msg);
        return Err(msg);
    }

    let skip_rows = skip_rows.unwrap_or(0);
    crate::dev_log::info(
        "validate_merge_schemas",
        &format!(
            "start files={} has_header={has_header} delimiter={delimiter:?} skip_rows={skip_rows}",
            input_paths.len()
        ),
    );
    let mut files = Vec::with_capacity(input_paths.len());
    let mut schemas = Vec::with_capacity(input_paths.len());

    for path in &input_paths {
        let separator = resolve_csv_delimiter(&delimiter, path, skip_rows);
        let schema = csv_schema(path, has_header, separator, skip_rows)?;
        files.push(FileSchemaPreview {
            path: path.clone(),
            fields: field_info_from_schema(schema.as_ref()),
        });
        schemas.push((path.clone(), schema));
    }

    let (reference_path, reference_schema) = &schemas[0];
    let mut diffs = Vec::new();

    for (path, schema) in schemas.iter().skip(1) {
        diffs.extend(compare_schemas(
            reference_schema.as_ref(),
            reference_path,
            schema.as_ref(),
            path,
        ));
    }

    let valid = diffs.is_empty();
    crate::dev_log::info(
        "validate_merge_schemas",
        &format!("ok valid={valid} diffs={}", diffs.len()),
    );

    Ok(SchemaValidationResult {
        valid,
        files,
        diffs,
    })
}

#[tauri::command]
pub async fn csv_to_parquet(
    input_path: String,
    output_path: Option<String>,
    has_header: bool,
    compression: String,
    delimiter: Option<String>,
    skip_rows: Option<usize>,
) -> Result<ConversionResult, String> {
    let output_path = output_path.unwrap_or_else(|| {
        default_output_path(&input_path, "parquet").unwrap_or_else(|_| input_path.clone())
    });

    let skip_rows = skip_rows.unwrap_or(0);
    let separator = resolve_csv_delimiter(&delimiter, &input_path, skip_rows);
    crate::dev_log::info(
        "csv_to_parquet",
        &format!(
            "start input={input_path} output={output_path} has_header={has_header} compression={compression} delimiter={delimiter:?} skip_rows={skip_rows} detected_sep={separator}"
        ),
    );
    let input_size_bytes = file_size(&input_path)?;
    let lf = csv_lazy(&input_path, has_header, separator, skip_rows)?
        .with_streaming(true);

    lf.sink_parquet(
        &output_path,
        parquet_write_options(&compression),
        None,
    )
    .map_err(map_err)?;

    let row_count = parquet_row_count(&output_path)?;
    let column_count = parquet_schema(&output_path)?.len();
    let output_size_bytes = file_size(&output_path)?;

    crate::dev_log::info(
        "csv_to_parquet",
        &format!(
            "ok rows={row_count} cols={column_count} output={output_path} in={input_size_bytes} out={output_size_bytes}"
        ),
    );

    Ok(ConversionResult {
        output_path,
        row_count,
        column_count,
        input_size_bytes,
        output_size_bytes,
    })
}

#[tauri::command]
pub async fn parquet_to_csv(
    input_path: String,
    output_path: Option<String>,
    select_columns: Vec<String>,
    row_limit: Option<usize>,
    delimiter: String,
) -> Result<ConversionResult, String> {
    let output_path = output_path.unwrap_or_else(|| {
        default_output_path(&input_path, "csv").unwrap_or_else(|_| input_path.clone())
    });

    crate::dev_log::info(
        "parquet_to_csv",
        &format!(
            "start input={input_path} output={output_path} select_columns={} row_limit={row_limit:?} delimiter={delimiter}",
            select_columns.len()
        ),
    );

    let input_size_bytes = file_size(&input_path)?;
    let mut lf =
        LazyFrame::scan_parquet(&input_path, ScanArgsParquet::default()).map_err(map_err)?;

    if !select_columns.is_empty() {
        let cols: Vec<Expr> = select_columns
            .iter()
            .map(|name| col(name.as_str()))
            .collect();
        lf = lf.select(cols);
    }

    if let Some(limit) = row_limit {
        lf = lf.limit(limit as u32);
    }

    // CSV is flat; nested columns (List/Struct/Array) would otherwise fail deep in the
    // writer with an opaque error. Surface an actionable message instead.
    let projected_schema = lf.clone().collect_schema().map_err(map_err)?;
    let nested_columns: Vec<String> = projected_schema
        .iter_fields()
        .filter(|field| is_nested_dtype(field.dtype()))
        .map(|field| field.name().to_string())
        .collect();
    if !nested_columns.is_empty() {
        let msg = format!(
            "CSV export does not support nested columns ({}). Deselect them in the schema preview and convert again.",
            nested_columns.join(", ")
        );
        crate::dev_log::error("parquet_to_csv", &msg);
        return Err(msg);
    }

    let mut csv_options = CsvWriterOptions::default();
    csv_options.serialize_options.separator = parse_delimiter(&delimiter);

    lf.with_streaming(true)
        .sink_csv(&output_path, csv_options, None)
        .map_err(map_err)?;

    let row_count = parquet_row_count(&input_path)?;
    let effective_rows = row_limit.map_or(row_count, |limit| limit.min(row_count));
    let column_count = projected_schema.len();
    let output_size_bytes = file_size(&output_path)?;

    crate::dev_log::info(
        "parquet_to_csv",
        &format!(
            "ok rows={effective_rows} cols={column_count} output={output_path} in={input_size_bytes} out={output_size_bytes}"
        ),
    );

    Ok(ConversionResult {
        output_path,
        row_count: effective_rows,
        column_count,
        input_size_bytes,
        output_size_bytes,
    })
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn merge_csvs_to_parquet<R: tauri::Runtime>(
    app: AppHandle<R>,
    input_paths: Vec<String>,
    output_path: String,
    has_header: bool,
    compression: String,
    schema_mode: String,
    delimiter: Option<String>,
    skip_rows: Option<usize>,
) -> Result<ConversionResult, String> {
    if input_paths.is_empty() {
        let msg = "At least one CSV file is required".to_string();
        crate::dev_log::error("merge_csvs_to_parquet", &msg);
        return Err(msg);
    }

    let skip_rows = skip_rows.unwrap_or(0);
    let mode = parse_schema_mode(&schema_mode);
    crate::dev_log::info(
        "merge_csvs_to_parquet",
        &format!(
            "start files={} output={output_path} has_header={has_header} compression={compression} schema_mode={schema_mode} delimiter={delimiter:?} skip_rows={skip_rows}",
            input_paths.len()
        ),
    );
    let files_total = input_paths.len();
    let mut bytes_read = 0_u64;
    let mut lazy_frames = Vec::with_capacity(files_total);

    if matches!(mode, SchemaMode::Strict) {
        let validation = validate_merge_schemas(
            input_paths.clone(),
            has_header,
            delimiter.clone(),
            Some(skip_rows),
        )
        .await?;
        if !validation.valid {
            let summary = validation
                .diffs
                .iter()
                .take(5)
                .map(|diff| format!("{}: {} ({})", diff.file, diff.column, diff.issue))
                .collect::<Vec<_>>()
                .join("; ");
            return Err({
                let msg = format!(
                    "Schema mismatch in strict mode. Fix differences or switch to permissive mode. {summary}"
                );
                crate::dev_log::error("merge_csvs_to_parquet", &msg);
                msg
            });
        }
    }

    for (index, path) in input_paths.iter().enumerate() {
        bytes_read += file_size(path)?;
        emit_merge_progress(
            &app,
            index,
            files_total,
            bytes_read,
            path,
        );

        let separator = resolve_csv_delimiter(&delimiter, path, skip_rows);
        lazy_frames.push(
            csv_lazy(path, has_header, separator, skip_rows)?
                .with_streaming(true),
        );
    }

    emit_merge_progress(
        &app,
        files_total.saturating_sub(1),
        files_total,
        bytes_read,
        "Writing Parquet...",
    );

    let merged = match mode {
        SchemaMode::Strict => concat(
            lazy_frames,
            UnionArgs {
                rechunk: false,
                parallel: true,
                ..Default::default()
            },
        )
        .map_err(map_err)?,
        SchemaMode::Permissive => concat_lf_diagonal(
            lazy_frames,
            UnionArgs {
                rechunk: false,
                parallel: true,
                ..Default::default()
            },
        )
        .map_err(map_err)?,
    };

    merged
        .with_streaming(true)
        .sink_parquet(
            &output_path,
            parquet_write_options(&compression),
            None,
        )
        .map_err(map_err)?;

    emit_merge_progress(
        &app,
        files_total,
        files_total,
        bytes_read,
        "Complete",
    );

    let input_size_bytes = bytes_read;
    let row_count = parquet_row_count(&output_path)?;
    let column_count = parquet_schema(&output_path)?.len();
    let output_size_bytes = file_size(&output_path)?;

    crate::dev_log::info(
        "merge_csvs_to_parquet",
        &format!(
            "ok rows={row_count} cols={column_count} output={output_path} in={input_size_bytes} out={output_size_bytes}"
        ),
    );

    Ok(ConversionResult {
        output_path,
        row_count,
        column_count,
        input_size_bytes,
        output_size_bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_csv() -> Option<String> {
        let path = "../test/Espacenet_search_result_20250509_1027.csv";
        std::path::Path::new(path)
            .exists()
            .then(|| path.to_string())
    }

    fn sample_parquet() -> Option<String> {
        let path = "../test/part-000134.parquet";
        std::path::Path::new(path)
            .exists()
            .then(|| path.to_string())
    }

    #[test]
    fn detects_common_delimiters() {
        let dir = std::env::temp_dir();

        let comma = dir.join("deu_comma.csv");
        fs::write(&comma, "a,b,c\n1,2,3\n").unwrap();
        assert_eq!(detect_delimiter(comma.to_str().unwrap(), 0), b',');

        let pipe = dir.join("deu_pipe.csv");
        fs::write(&pipe, "a|b|c|d\n1|2|3|4\n").unwrap();
        assert_eq!(detect_delimiter(pipe.to_str().unwrap(), 0), b'|');

        let tab = dir.join("deu_tab.csv");
        fs::write(&tab, "a\tb\tc\n1\t2\t3\n").unwrap();
        assert_eq!(detect_delimiter(tab.to_str().unwrap(), 0), b'\t');
    }

    #[test]
    fn detects_delimiter_skipping_preamble() {
        let Some(csv) = sample_csv() else {
            return;
        };
        // First lines use ';' as well, but detection must remain ';' at the header row.
        assert_eq!(detect_delimiter(&csv, 7), b';');
    }

    #[test]
    fn auto_resolution_prefers_detection() {
        let dir = std::env::temp_dir();
        let semi = dir.join("deu_auto.csv");
        fs::write(&semi, "x;y;z\n1;2;3\n").unwrap();
        let path = semi.to_str().unwrap();
        assert_eq!(resolve_csv_delimiter(&None, path, 0), b';');
        assert_eq!(resolve_csv_delimiter(&Some("auto".into()), path, 0), b';');
        // Explicit choice overrides detection.
        assert_eq!(resolve_csv_delimiter(&Some("tab".into()), path, 0), b'\t');
    }

    #[test]
    fn reads_semicolon_csv_with_skipped_preamble() {
        let Some(csv) = sample_csv() else {
            return;
        };
        let separator = resolve_csv_delimiter(&Some("auto".into()), &csv, 7);
        let schema = csv_schema(&csv, true, separator, 7).unwrap();
        // The real header (No;Title;Inventors;...) must yield several columns.
        assert!(schema.len() > 3, "expected multi-column schema, got {}", schema.len());
        let names: Vec<String> = schema.iter_names().map(|n| n.to_string()).collect();
        assert!(names.iter().any(|n| n == "Title"), "missing Title column in {names:?}");
    }

    #[test]
    fn reading_semicolon_csv_as_comma_yields_single_column() {
        // Regression guard: the old comma-only behavior collapsed the file to 1 column.
        let Some(csv) = sample_csv() else {
            return;
        };
        let schema = csv_schema(&csv, true, b',', 7).unwrap();
        assert_eq!(schema.len(), 1);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn converts_sample_csv_to_parquet() {
        let Some(csv) = sample_csv() else {
            return;
        };
        let out = std::env::temp_dir().join("deu_convert_out.parquet");
        let _ = fs::remove_file(&out);

        let result = csv_to_parquet(
            csv,
            Some(out.to_string_lossy().into_owned()),
            true,
            "snappy".into(),
            Some("auto".into()),
            Some(7),
        )
        .await
        .expect("conversion should succeed");

        assert!(result.row_count > 0, "expected rows, got {}", result.row_count);
        assert!(
            result.column_count > 3,
            "expected multiple columns, got {}",
            result.column_count
        );
        let _ = fs::remove_file(&out);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn previews_sample_parquet_schema() {
        let Some(parquet) = sample_parquet() else {
            return;
        };
        let preview = preview_parquet_schema(parquet).await.expect("preview ok");
        assert!(!preview.fields.is_empty(), "parquet schema should not be empty");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn inspects_sample_parquet_metadata_and_preview() {
        let Some(parquet) = sample_parquet() else {
            return;
        };
        let inspection = inspect_parquet(parquet).await.expect("inspect ok");
        assert!(inspection.row_count > 0, "expected row count");
        assert!(inspection.row_group_count > 0, "expected row groups");
        assert!(!inspection.fields.is_empty(), "expected schema fields");
        assert!(!inspection.preview.columns.is_empty(), "expected preview columns");
        assert!(inspection.preview.rows.len() <= 50, "preview should be bounded");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn parquet_round_trips_to_csv() {
        let Some(parquet) = sample_parquet() else {
            return;
        };
        // Project only flat columns so nested data does not block the export.
        let schema = parquet_schema(&parquet).unwrap();
        let flat_columns: Vec<String> = schema
            .iter_fields()
            .filter(|field| !is_nested_dtype(field.dtype()))
            .map(|field| field.name().to_string())
            .collect();
        assert!(!flat_columns.is_empty(), "sample parquet has no flat columns");

        let out = std::env::temp_dir().join("deu_roundtrip.csv");
        let _ = fs::remove_file(&out);

        let result = parquet_to_csv(
            parquet,
            Some(out.to_string_lossy().into_owned()),
            flat_columns,
            Some(10),
            ",".into(),
        )
        .await
        .expect("parquet to csv should succeed");

        assert!(result.output_size_bytes > 0);
        let _ = fs::remove_file(&out);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn nested_columns_produce_clear_error() {
        let Some(parquet) = sample_parquet() else {
            return;
        };
        let schema = parquet_schema(&parquet).unwrap();
        let has_nested = schema.iter_fields().any(|field| is_nested_dtype(field.dtype()));
        if !has_nested {
            return; // Sample has no nested columns; nothing to assert.
        }

        let out = std::env::temp_dir().join("deu_nested.csv");
        let _ = fs::remove_file(&out);
        let err = parquet_to_csv(
            parquet,
            Some(out.to_string_lossy().into_owned()),
            Vec::new(),
            Some(10),
            ",".into(),
        )
        .await
        .expect_err("nested columns should be rejected");

        assert!(err.contains("nested"), "expected nested-column guidance, got: {err}");
        let _ = fs::remove_file(&out);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn preview_csv_command_auto_detects_semicolon() {
        let Some(csv) = sample_csv() else {
            return;
        };
        let preview = preview_csv_schema(csv, true, Some("auto".into()), Some(7))
            .await
            .expect("preview should succeed");
        assert!(
            preview.fields.len() > 3,
            "expected multi-column preview, got {}",
            preview.fields.len()
        );
        assert!(
            preview.fields.iter().any(|field| field.name == "Title"),
            "Title column should be present"
        );
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn preview_csv_command_honors_explicit_delimiter() {
        let Some(csv) = sample_csv() else {
            return;
        };
        let preview = preview_csv_schema(csv, true, Some("semicolon".into()), Some(7))
            .await
            .expect("preview should succeed");
        assert!(preview.fields.len() > 3);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn validate_merge_schemas_accepts_identical_files() {
        let Some(csv) = sample_csv() else {
            return;
        };
        // Same file twice => identical schemas => valid in strict mode.
        let report = validate_merge_schemas(
            vec![csv.clone(), csv],
            true,
            Some("auto".into()),
            Some(7),
        )
        .await
        .expect("validation should succeed");

        assert!(report.valid, "identical schemas should validate: {:?}", report.diffs);
        assert_eq!(report.files.len(), 2);
        assert!(report.files[0].fields.len() > 3);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn validate_merge_schemas_rejects_empty_input() {
        let err = validate_merge_schemas(Vec::new(), true, None, None)
            .await
            .expect_err("empty input must error");
        assert!(err.contains("at least one") || err.contains("At least one"));
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn skip_rows_reduces_row_count() {
        let csv = std::env::temp_dir().join("deu_skiprows.csv");
        fs::write(&csv, "junk line\nname,value\na,1\nb,2\nc,3\n").unwrap();
        let csv_path = csv.to_string_lossy().into_owned();

        let out = std::env::temp_dir().join("deu_skiprows.parquet");
        let _ = fs::remove_file(&out);
        let result = csv_to_parquet(
            csv_path,
            Some(out.to_string_lossy().into_owned()),
            true,
            "snappy".into(),
            Some("comma".into()),
            Some(1),
        )
        .await
        .expect("conversion should succeed");

        // After skipping the junk line and consuming the header, 3 data rows remain.
        assert_eq!(result.row_count, 3);
        assert_eq!(result.column_count, 2);
        let _ = fs::remove_file(&out);
        let _ = fs::remove_file(&csv);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn inspects_avro_container_file() {
        let schema = apache_avro::Schema::parse_str(
            r#"
            {
              "type": "record",
              "name": "Event",
              "fields": [
                {"name": "id", "type": "long"},
                {"name": "kind", "type": "string"},
                {"name": "optional_note", "type": ["null", "string"], "default": null}
              ]
            }
            "#,
        )
        .unwrap();

        let path = std::env::temp_dir().join("deu_events.avro");
        let _ = fs::remove_file(&path);
        let mut writer = apache_avro::Writer::new(&schema, Vec::new());
        let mut first = apache_avro::types::Record::new(&schema).unwrap();
        first.put("id", 1i64);
        first.put("kind", "created");
        first.put("optional_note", AvroValue::Union(0, Box::new(AvroValue::Null)));
        writer.append(first).unwrap();

        let mut second = apache_avro::types::Record::new(&schema).unwrap();
        second.put("id", 2i64);
        second.put("kind", "updated");
        second.put(
            "optional_note",
            AvroValue::Union(1, Box::new(AvroValue::String("changed".to_string()))),
        );
        writer.append(second).unwrap();
        let encoded = writer.into_inner().unwrap();
        fs::write(&path, encoded).unwrap();

        let inspection = inspect_avro(path.to_string_lossy().into_owned())
            .await
            .expect("inspect avro ok");

        assert_eq!(inspection.record_count, 2);
        assert_eq!(inspection.fields.len(), 3);
        assert!(inspection.fields.iter().any(|field| field.name == "kind"));
        assert!(
            inspection
                .fields
                .iter()
                .any(|field| field.name == "optional_note" && field.nullable)
        );
        assert_eq!(inspection.preview.rows.len(), 2);
        assert!(inspection.schema_json.contains("\"Event\""));

        let _ = fs::remove_file(&path);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn merges_mismatched_csvs_permissively() {
        let app = tauri::test::mock_app();
        let dir = std::env::temp_dir();
        let a = dir.join("deu_merge_a.csv");
        let b = dir.join("deu_merge_b.csv");
        fs::write(&a, "id,name\n1,alice\n2,bob\n").unwrap();
        fs::write(&b, "id,city\n3,paris\n").unwrap();

        let out = dir.join("deu_merge_out.parquet");
        let _ = fs::remove_file(&out);

        let result = merge_csvs_to_parquet(
            app.handle().clone(),
            vec![
                a.to_string_lossy().into_owned(),
                b.to_string_lossy().into_owned(),
            ],
            out.to_string_lossy().into_owned(),
            true,
            "snappy".into(),
            "permissive".into(),
            Some("comma".into()),
            None,
        )
        .await
        .expect("permissive merge should succeed");

        // Diagonal concat: 3 rows, union of columns (id, name, city).
        assert_eq!(result.row_count, 3);
        assert_eq!(result.column_count, 3);

        let _ = fs::remove_file(&out);
        let _ = fs::remove_file(&a);
        let _ = fs::remove_file(&b);
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn strict_merge_rejects_mismatched_columns() {
        let app = tauri::test::mock_app();
        let dir = std::env::temp_dir();
        let a = dir.join("deu_strict_a.csv");
        let b = dir.join("deu_strict_b.csv");
        fs::write(&a, "id,name\n1,alice\n").unwrap();
        fs::write(&b, "id,city\n2,paris\n").unwrap();

        let err = merge_csvs_to_parquet(
            app.handle().clone(),
            vec![
                a.to_string_lossy().into_owned(),
                b.to_string_lossy().into_owned(),
            ],
            dir.join("deu_strict_out.parquet")
                .to_string_lossy()
                .into_owned(),
            true,
            "snappy".into(),
            "strict".into(),
            Some("comma".into()),
            None,
        )
        .await
        .expect_err("strict merge of mismatched schemas must fail");

        assert!(err.contains("Schema mismatch"), "got: {err}");
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn merge_rejects_empty_input() {
        let app = tauri::test::mock_app();
        let err = merge_csvs_to_parquet(
            app.handle().clone(),
            Vec::new(),
            "unused.parquet".into(),
            true,
            "snappy".into(),
            "permissive".into(),
            None,
            None,
        )
        .await
        .expect_err("empty input list must error");
        assert!(err.contains("At least one"), "got: {err}");
    }

    /// Rewrite every absolute path in a serialized result to its file name so the
    /// committed expectations are machine-independent.
    fn normalize_paths(value: &mut serde_json::Value) {
        match value {
            serde_json::Value::Object(map) => {
                for (key, val) in map.iter_mut() {
                    if matches!(key.as_str(), "path" | "file" | "output_path") {
                        if let serde_json::Value::String(text) = val {
                            if let Some(name) = std::path::Path::new(text.as_str()).file_name() {
                                *text = name.to_string_lossy().into_owned();
                            }
                        }
                    } else {
                        normalize_paths(val);
                    }
                }
            }
            serde_json::Value::Array(items) => {
                for item in items {
                    normalize_paths(item);
                }
            }
            _ => {}
        }
    }

    fn write_json(path: &std::path::Path, value: &impl Serialize) {
        let mut normalized = serde_json::to_value(value).unwrap();
        normalize_paths(&mut normalized);
        let pretty = serde_json::to_string_pretty(&normalized).unwrap();
        fs::write(path, format!("{pretty}\n")).unwrap();
    }

    /// Regenerates the committed cross-engine fixtures in `e2e/fixtures/`.
    ///
    /// These pin what the *current* Polars/Avro backend produces. Chunk 3's
    /// arrow-rs WASM engine must reproduce the same observable results, so this
    /// generator only runs on demand and is deleted with this file.
    ///
    /// Run: `cargo test --lib generate_e2e_fixtures -- --ignored --nocapture`
    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    #[ignore = "regenerates e2e fixtures on demand"]
    async fn generate_e2e_fixtures() {
        let root = PathBuf::from("../e2e/fixtures");
        let csv_dir = root.join("csv");
        let parquet_dir = root.join("parquet");
        let avro_dir = root.join("avro");
        let expected_dir = root.join("expected");
        for dir in [&csv_dir, &parquet_dir, &avro_dir, &expected_dir] {
            fs::create_dir_all(dir).unwrap();
        }

        let path_str = |p: &std::path::Path| p.to_string_lossy().into_owned();

        // --- CSV inputs -------------------------------------------------
        fs::write(
            csv_dir.join("people.csv"),
            "id,name,age,city\n1,Alice,30,London\n2,Bob,25,Paris\n3,Carol,41,Berlin\n4,Dan,37,Madrid\n5,Eve,29,Rome\n",
        )
        .unwrap();

        fs::write(
            csv_dir.join("preamble_semicolon.csv"),
            "Report generated: 2026-01-01\nSource: legacy-export\nRows: 5\n---\nWarning: do not edit\nEncoding: UTF-8\nDelimiter: ;\nNo;Title;Inventors;Country\n1;Widget;Alice;US\n2;Gadget;Bob;DE\n3;Sprocket;Carol;FR\n4;Bolt;Dan;ES\n5;Nut;Eve;IT\n",
        )
        .unwrap();

        fs::write(
            csv_dir.join("tab.tsv"),
            "id\tname\tvalue\n1\talpha\t10\n2\tbeta\t20\n3\tgamma\t30\n",
        )
        .unwrap();

        fs::write(
            csv_dir.join("pipe.csv"),
            "id|name|note\n1|alpha|first\n2|beta|second\n3|gamma|third\n",
        )
        .unwrap();

        fs::write(csv_dir.join("merge_a.csv"), "id,name\n1,Alice\n2,Bob\n").unwrap();
        fs::write(csv_dir.join("merge_b.csv"), "id,city\n3,Paris\n4,Berlin\n").unwrap();

        // --- CSV schema expectations ------------------------------------
        let csv_cases: [(&str, bool, usize); 6] = [
            ("people.csv", true, 0),
            ("preamble_semicolon.csv", true, 7),
            ("tab.tsv", true, 0),
            ("pipe.csv", true, 0),
            ("merge_a.csv", true, 0),
            ("merge_b.csv", true, 0),
        ];
        for (name, has_header, skip_rows) in csv_cases {
            let schema = preview_csv_schema(
                path_str(&csv_dir.join(name)),
                has_header,
                None,
                Some(skip_rows),
            )
            .await
            .unwrap();
            let stem = std::path::Path::new(name)
                .file_stem()
                .unwrap()
                .to_string_lossy()
                .into_owned();
            write_json(&expected_dir.join(format!("csv_{stem}.schema.json")), &schema);
        }

        // --- CSV -> Parquet, one file per codec -------------------------
        let people = path_str(&csv_dir.join("people.csv"));
        let mut conversions = serde_json::Map::new();
        for codec in ["snappy", "gzip", "zstd", "none"] {
            let label = if codec == "none" { "uncompressed" } else { codec };
            let out = parquet_dir.join(format!("people_{codec}.parquet"));
            let _ = fs::remove_file(&out);
            let result = csv_to_parquet(
                people.clone(),
                Some(path_str(&out)),
                true,
                codec.to_string(),
                Some("comma".to_string()),
                Some(0),
            )
            .await
            .unwrap();
            conversions.insert(
                label.to_string(),
                serde_json::json!({
                    "row_count": result.row_count,
                    "column_count": result.column_count,
                }),
            );
            let inspection = inspect_parquet(path_str(&out)).await.unwrap();
            write_json(
                &expected_dir.join(format!("parquet_people_{label}.inspect.json")),
                &inspection,
            );
        }
        write_json(
            &expected_dir.join("csv_to_parquet.json"),
            &serde_json::Value::Object(conversions),
        );

        // --- Multi-row-group Parquet (3 row groups of 2 rows) -----------
        let mut multi = df![
            "id" => [1i64, 2, 3, 4, 5, 6],
            "label" => ["a", "b", "c", "d", "e", "f"],
        ]
        .unwrap();
        let multi_path = parquet_dir.join("multi_row_group.parquet");
        let multi_file = fs::File::create(&multi_path).unwrap();
        ParquetWriter::new(multi_file)
            .with_compression(ParquetCompression::Snappy)
            .with_row_group_size(Some(2))
            .finish(&mut multi)
            .unwrap();
        let multi_inspect = inspect_parquet(path_str(&multi_path)).await.unwrap();
        assert_eq!(multi_inspect.row_group_count, 3, "expected 3 row groups");
        write_json(
            &expected_dir.join("parquet_multi_row_group.inspect.json"),
            &multi_inspect,
        );

        // --- Nested (List) Parquet: valid to read, rejected by CSV ------
        let mut tags =
            ListPrimitiveChunkedBuilder::<Int64Type>::new("tags".into(), 2, 6, DataType::Int64);
        tags.append_slice(&[1i64, 2, 3]);
        tags.append_slice(&[4i64]);
        let tags = tags.finish().into_series();
        let ids = Series::new("id".into(), &[1i64, 2]);
        let mut nested = DataFrame::new(vec![ids.into(), tags.into()]).unwrap();
        let nested_path = parquet_dir.join("nested.parquet");
        let nested_file = fs::File::create(&nested_path).unwrap();
        ParquetWriter::new(nested_file)
            .with_compression(ParquetCompression::Snappy)
            .finish(&mut nested)
            .unwrap();
        let nested_inspect = inspect_parquet(path_str(&nested_path)).await.unwrap();
        write_json(
            &expected_dir.join("parquet_nested.inspect.json"),
            &nested_inspect,
        );

        // --- Parquet -> CSV projection ----------------------------------
        // Streaming reads emit rows in a non-deterministic order, so the
        // committed oracle is the full projected row *set*, sorted.
        let projected = expected_dir.join("parquet_people_to_csv.csv");
        let _ = fs::remove_file(&projected);
        let projection = parquet_to_csv(
            path_str(&parquet_dir.join("people_snappy.parquet")),
            Some(path_str(&projected)),
            vec!["id".to_string(), "name".to_string()],
            None,
            ",".to_string(),
        )
        .await
        .unwrap();
        let raw = fs::read_to_string(&projected).unwrap();
        let mut lines = raw.lines();
        let header = lines.next().unwrap_or_default().to_string();
        let mut rows: Vec<&str> = lines.filter(|line| !line.is_empty()).collect();
        rows.sort_unstable();
        fs::write(&projected, format!("{header}\n{}\n", rows.join("\n"))).unwrap();
        write_json(
            &expected_dir.join("parquet_people_to_csv.meta.json"),
            &serde_json::json!({
                "row_count": projection.row_count,
                "column_count": projection.column_count,
            }),
        );

        // --- Merge: mismatched schemas (validation + permissive merge) --
        let validation = validate_merge_schemas(
            vec![
                path_str(&csv_dir.join("merge_a.csv")),
                path_str(&csv_dir.join("merge_b.csv")),
            ],
            true,
            Some("comma".to_string()),
            Some(0),
        )
        .await
        .unwrap();
        assert!(!validation.valid, "mismatched columns must be invalid");
        write_json(
            &expected_dir.join("merge_mismatch.validate.json"),
            &validation,
        );

        let app = tauri::test::mock_app();
        let merged_path = parquet_dir.join("merged_permissive.parquet");
        let _ = fs::remove_file(&merged_path);
        let merged = merge_csvs_to_parquet(
            app.handle().clone(),
            vec![
                path_str(&csv_dir.join("merge_a.csv")),
                path_str(&csv_dir.join("merge_b.csv")),
            ],
            path_str(&merged_path),
            true,
            "snappy".to_string(),
            "permissive".to_string(),
            Some("comma".to_string()),
            Some(0),
        )
        .await
        .unwrap();
        write_json(
            &expected_dir.join("merge_permissive.json"),
            &serde_json::json!({
                "row_count": merged.row_count,
                "column_count": merged.column_count,
            }),
        );
        let merged_inspect = inspect_parquet(path_str(&merged_path)).await.unwrap();
        write_json(
            &expected_dir.join("parquet_merged_permissive.inspect.json"),
            &merged_inspect,
        );

        // --- Avro with a null union -------------------------------------
        let avro_schema = apache_avro::Schema::parse_str(
            r#"
            {
              "type": "record",
              "name": "Event",
              "fields": [
                { "name": "id", "type": "long" },
                { "name": "kind", "type": "string" },
                { "name": "optional_note", "type": ["null", "string"], "default": null }
              ]
            }
            "#,
        )
        .unwrap();
        let avro_path = avro_dir.join("events.avro");
        let mut avro_writer = apache_avro::Writer::new(&avro_schema, Vec::new());
        let mut first = apache_avro::types::Record::new(&avro_schema).unwrap();
        first.put("id", 1i64);
        first.put("kind", "created");
        first.put("optional_note", AvroValue::Union(0, Box::new(AvroValue::Null)));
        avro_writer.append(first).unwrap();
        let mut second = apache_avro::types::Record::new(&avro_schema).unwrap();
        second.put("id", 2i64);
        second.put("kind", "updated");
        second.put(
            "optional_note",
            AvroValue::Union(1, Box::new(AvroValue::String("changed".to_string()))),
        );
        avro_writer.append(second).unwrap();
        fs::write(&avro_path, avro_writer.into_inner().unwrap()).unwrap();

        let avro_inspect = inspect_avro(path_str(&avro_path)).await.unwrap();
        assert_eq!(avro_inspect.record_count, 2);
        write_json(
            &expected_dir.join("avro_events.inspect.json"),
            &avro_inspect,
        );

        eprintln!("fixtures written to {}", root.display());
    }
}
