//! Client-side Parquet/Avro engine for the DataEngUtils browser app.
//!
//! Pure logic (parsing, schema inference, conversion) lives in the modules
//! below and is testable on the host. The `#[wasm_bindgen]` functions at the
//! bottom are a thin adapter: `Uint8Array` in, `Uint8Array`/JS object out, and
//! `{ code, message }` errors.

pub mod avro;
pub mod csv;
pub mod format;
pub mod json;
pub mod merge;
pub mod parquet;
pub mod profile;
pub mod query;
pub mod repair;
pub mod schema;
pub mod types;

pub use types::*;

use wasm_bindgen::prelude::*;

fn to_js<T: serde::Serialize>(value: &T) -> Result<JsValue, JsValue> {
    // `None` -> `null` (not `undefined`) so the TypeScript `| null` types hold.
    let serializer = serde_wasm_bindgen::Serializer::new().serialize_missing_as_null(true);
    value.serialize(&serializer).map_err(js_error)
}

fn js_error(error: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&error.to_string())
}

/// Convert an engine failure into a thrown JS `{ code, message }`.
fn throw(error: EngineError) -> JsValue {
    serde_wasm_bindgen::to_value(&error).unwrap_or_else(|_| JsValue::from_str(&error.message))
}

type JsResult<T> = Result<T, JsValue>;

fn conversion_to_js(output: ConversionOutput) -> JsResult<JsValue> {
    let object = js_sys::Object::new();
    let bytes = js_sys::Uint8Array::from(output.bytes.as_slice());
    js_sys::Reflect::set(&object, &"bytes".into(), &bytes)?;
    js_sys::Reflect::set(
        &object,
        &"rowCount".into(),
        &JsValue::from_f64(output.row_count as f64),
    )?;
    js_sys::Reflect::set(
        &object,
        &"columnCount".into(),
        &JsValue::from_f64(output.column_count as f64),
    )?;
    Ok(object.into())
}

fn collect_files(files: &js_sys::Array) -> JsResult<Vec<Vec<u8>>> {
    let mut out = Vec::with_capacity(files.length() as usize);
    for value in files.iter() {
        let typed = js_sys::Uint8Array::new(&value);
        out.push(typed.to_vec());
    }
    Ok(out)
}

fn collect_names(names: &js_sys::Array) -> Vec<String> {
    names
        .iter()
        .map(|value| value.as_string().unwrap_or_default())
        .collect()
}

#[wasm_bindgen]
pub fn inspect_parquet(name: &str, bytes: &[u8]) -> JsResult<JsValue> {
    to_js(&parquet::inspect_parquet(name, bytes).map_err(throw)?)
}

#[wasm_bindgen]
pub fn parquet_schema(name: &str, bytes: &[u8]) -> JsResult<JsValue> {
    to_js(&parquet::parquet_schema(name, bytes).map_err(throw)?)
}

#[wasm_bindgen]
pub fn inspect_avro(name: &str, bytes: &[u8]) -> JsResult<JsValue> {
    to_js(&avro::inspect_avro(name, bytes).map_err(throw)?)
}

#[wasm_bindgen]
pub fn csv_schema(
    name: &str,
    bytes: &[u8],
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: usize,
) -> JsResult<JsValue> {
    let options = CsvOptions {
        has_header,
        delimiter,
        skip_rows,
    };
    to_js(&csv::csv_schema(name, bytes, &options).map_err(throw)?)
}

#[wasm_bindgen]
pub fn parquet_to_csv(
    bytes: &[u8],
    select_columns: js_sys::Array,
    row_limit: Option<usize>,
    delimiter: String,
) -> JsResult<JsValue> {
    let options = ParquetToCsvOptions {
        select_columns: collect_names(&select_columns),
        row_limit,
        delimiter,
    };
    conversion_to_js(parquet::parquet_to_csv(bytes, &options).map_err(throw)?)
}

#[wasm_bindgen]
pub fn csv_to_parquet(
    bytes: &[u8],
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: usize,
    compression: String,
) -> JsResult<JsValue> {
    let options = CsvToParquetOptions {
        csv: CsvOptions {
            has_header,
            delimiter,
            skip_rows,
        },
        compression,
    };
    conversion_to_js(parquet::csv_to_parquet(bytes, &options).map_err(throw)?)
}

#[wasm_bindgen]
pub fn validate_merge_schemas(
    names: js_sys::Array,
    files: js_sys::Array,
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: usize,
) -> JsResult<JsValue> {
    let options = CsvOptions {
        has_header,
        delimiter,
        skip_rows,
    };
    let names = collect_names(&names);
    let files = collect_files(&files)?;
    let refs: Vec<&[u8]> = files.iter().map(Vec::as_slice).collect();
    to_js(&merge::validate_merge_schemas(&names, &refs, &options).map_err(throw)?)
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn merge_csvs(
    names: js_sys::Array,
    files: js_sys::Array,
    mode: &str,
    has_header: bool,
    delimiter: Option<String>,
    skip_rows: usize,
    compression: String,
    on_progress: Option<js_sys::Function>,
) -> JsResult<JsValue> {
    let options = CsvOptions {
        has_header,
        delimiter,
        skip_rows,
    };
    let mode = if mode.eq_ignore_ascii_case("permissive") {
        SchemaMode::Permissive
    } else {
        SchemaMode::Strict
    };
    let names = collect_names(&names);
    let files = collect_files(&files)?;
    let refs: Vec<&[u8]> = files.iter().map(Vec::as_slice).collect();

    let mut progress = |done: usize, total: usize, bytes_read: u64, current: &str| {
        if let Some(callback) = &on_progress {
            let _ = callback.call4(
                &JsValue::NULL,
                &JsValue::from_f64(done as f64),
                &JsValue::from_f64(total as f64),
                &JsValue::from_f64(bytes_read as f64),
                &JsValue::from_str(current),
            );
        }
    };

    conversion_to_js(
        merge::merge_csvs(&names, &refs, mode, &options, &compression, &mut progress)
            .map_err(throw)?,
    )
}

fn parse_query(query_json: &str) -> JsResult<query::Query> {
    serde_json::from_str(query_json)
        .map_err(|error| JsValue::from_str(&format!("Invalid query: {error}")))
}

#[wasm_bindgen]
pub fn query_parquet(name: &str, bytes: &[u8], query_json: &str) -> JsResult<JsValue> {
    let query = parse_query(query_json)?;
    to_js(&query::query_preview(name, bytes, &query).map_err(throw)?)
}

#[wasm_bindgen]
pub fn export_query(bytes: &[u8], query_json: &str, format: &str) -> JsResult<JsValue> {
    let query = parse_query(query_json)?;
    conversion_to_js(query::export_query(bytes, &query, format).map_err(throw)?)
}

#[wasm_bindgen]
pub fn prune_row_groups(bytes: &[u8], filter_json: &str) -> JsResult<JsValue> {
    let filter: query::Filter = serde_json::from_str(filter_json)
        .map_err(|error| JsValue::from_str(&format!("Invalid filter: {error}")))?;
    to_js(&query::prune_row_groups(bytes, &filter).map_err(throw)?)
}

#[wasm_bindgen]
pub fn parquet_to_json(bytes: &[u8], mode: &str) -> JsResult<JsValue> {
    conversion_to_js(json::parquet_to_json(bytes, mode).map_err(throw)?)
}

#[wasm_bindgen]
pub fn compare_parquet_schemas(a: &[u8], b: &[u8], mode: &str) -> JsResult<JsValue> {
    to_js(&schema::compare_parquet_schemas(a, b, mode).map_err(throw)?)
}

#[wasm_bindgen]
pub fn profile_parquet(bytes: &[u8], sample_cap: usize) -> JsResult<JsValue> {
    to_js(&profile::profile_parquet(bytes, sample_cap).map_err(throw)?)
}

fn repair_to_js(result: repair::RepairResult) -> JsResult<JsValue> {
    let object = js_sys::Object::new();
    match &result.bytes {
        Some(bytes) => js_sys::Reflect::set(
            &object,
            &"bytes".into(),
            &js_sys::Uint8Array::from(bytes.as_slice()),
        )?,
        None => js_sys::Reflect::set(&object, &"bytes".into(), &JsValue::NULL)?,
    };
    js_sys::Reflect::set(&object, &"policy".into(), &JsValue::from_str(&result.policy))?;
    for (key, value) in [
        ("groupsTotal", result.groups_total),
        ("groupsRead", result.groups_read),
        ("groupsFailed", result.groups_failed),
        ("rowsRecovered", result.rows_recovered),
        ("rowsLost", result.rows_lost),
    ] {
        js_sys::Reflect::set(&object, &key.into(), &JsValue::from_f64(value as f64))?;
    }
    Ok(object.into())
}

#[wasm_bindgen]
pub fn repair_parquet(bytes: &[u8], policy: &str) -> JsResult<JsValue> {
    repair_to_js(repair::repair_parquet(bytes, policy).map_err(throw)?)
}
