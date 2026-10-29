use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FieldInfo {
    pub name: String,
    pub dtype: String,
    pub nullable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FileSchemaPreview {
    pub path: String,
    pub fields: Vec<FieldInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct KeyValueInfo {
    pub key: String,
    pub value: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct PreviewTable {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ParquetRowGroupInfo {
    pub index: usize,
    pub row_count: usize,
    pub compressed_size_bytes: usize,
    pub uncompressed_size_bytes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ParquetColumnStats {
    pub name: String,
    pub null_count: Option<i64>,
    pub min: Option<String>,
    pub max: Option<String>,
    pub compression: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AvroInspectResult {
    pub path: String,
    pub file_size_bytes: u64,
    pub record_count: usize,
    pub schema_json: String,
    pub fields: Vec<FieldInfo>,
    pub user_metadata: Vec<KeyValueInfo>,
    pub preview: PreviewTable,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ColumnDiff {
    pub file: String,
    pub column: String,
    pub issue: String,
    pub expected_type: Option<String>,
    pub actual_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SchemaValidationResult {
    pub valid: bool,
    pub files: Vec<FileSchemaPreview>,
    pub diffs: Vec<ColumnDiff>,
}

/// Result of a format conversion. `bytes` is the converted file content.
#[derive(Debug, Clone)]
pub struct ConversionOutput {
    pub bytes: Vec<u8>,
    pub row_count: usize,
    pub column_count: usize,
}

/// How to read a CSV source. `delimiter` is `None`/`"auto"`/`""` for auto-detection.
#[derive(Debug, Clone)]
pub struct CsvOptions {
    pub has_header: bool,
    pub delimiter: Option<String>,
    pub skip_rows: usize,
}

impl Default for CsvOptions {
    fn default() -> Self {
        Self {
            has_header: true,
            delimiter: None,
            skip_rows: 0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ParquetToCsvOptions {
    pub select_columns: Vec<String>,
    pub row_limit: Option<usize>,
    pub delimiter: String,
}

#[derive(Debug, Clone)]
pub struct CsvToParquetOptions {
    pub csv: CsvOptions,
    pub compression: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SchemaMode {
    Strict,
    Permissive,
}

/// A typed engine failure. `code` is stable for the frontend; `message` is user-facing.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct EngineError {
    pub code: String,
    pub message: String,
}

impl EngineError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
        }
    }
}

impl std::fmt::Display for EngineError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message)
    }
}

pub type EngineResult<T> = Result<T, EngineError>;

pub fn err(code: &str, message: impl std::fmt::Display) -> EngineError {
    EngineError::new(code, message.to_string())
}
