#![cfg(target_arch = "wasm32")]

//! Boundary tests: exercise the actual `#[wasm_bindgen]` exports in a browser.

use wasm_bindgen_test::*;

use dataengutils_engine::{
    compare_parquet_schemas, csv_to_parquet, export_query, inspect_avro, inspect_parquet,
    parquet_to_csv, parquet_to_json, profile_parquet, prune_row_groups, query_parquet,
    repair_parquet,
};

wasm_bindgen_test_configure!(run_in_browser);

const PEOPLE_SNAPPY: &[u8] = include_bytes!("../../e2e/fixtures/parquet/people_snappy.parquet");
const EVENTS_AVRO: &[u8] = include_bytes!("../../e2e/fixtures/avro/events.avro");
const PEOPLE_CSV: &[u8] = include_bytes!("../../e2e/fixtures/csv/people.csv");
const MULTI_ROW_GROUP: &[u8] =
    include_bytes!("../../e2e/fixtures/parquet/multi_row_group.parquet");
const SCHEMA_A: &[u8] = include_bytes!("../../e2e/fixtures/parquet/schema_a.parquet");
const SCHEMA_B: &[u8] = include_bytes!("../../e2e/fixtures/parquet/schema_b.parquet");
const PROFILE: &[u8] = include_bytes!("../../e2e/fixtures/parquet/profile.parquet");
const DAMAGED: &[u8] = include_bytes!("../../e2e/fixtures/parquet/damaged.parquet");

fn as_json(value: wasm_bindgen::JsValue) -> serde_json::Value {
    serde_wasm_bindgen::from_value(value).expect("value deserializes")
}

fn field(value: &wasm_bindgen::JsValue, key: &str) -> wasm_bindgen::JsValue {
    js_sys::Reflect::get(value, &key.into()).expect("field present")
}

#[wasm_bindgen_test]
fn inspects_parquet_over_the_boundary() {
    let value = inspect_parquet("people_snappy.parquet", PEOPLE_SNAPPY).unwrap();
    let inspection = as_json(value);
    assert_eq!(inspection["row_count"], 5);
    assert_eq!(inspection["fields"][0]["name"], "id");
    assert_eq!(inspection["fields"][0]["dtype"], "i64");
    assert_eq!(inspection["preview"]["rows"][0][1], "\"Alice\"");
}

#[wasm_bindgen_test]
fn converts_csv_to_parquet_and_back() {
    let converted = csv_to_parquet(PEOPLE_CSV, true, None, 0, "snappy".to_string()).unwrap();
    assert_eq!(field(&converted, "rowCount").as_f64(), Some(5.0));
    assert_eq!(field(&converted, "columnCount").as_f64(), Some(4.0));

    let bytes: Vec<u8> = js_sys::Uint8Array::new(&field(&converted, "bytes")).to_vec();
    let inspection = as_json(inspect_parquet("people.parquet", &bytes).unwrap());
    assert_eq!(inspection["row_count"], 5);
}

#[wasm_bindgen_test]
fn parquet_to_csv_returns_bytes() {
    let value = parquet_to_csv(
        PEOPLE_SNAPPY,
        js_sys::Array::new(),
        None,
        ",".to_string(),
    )
    .unwrap();
    let bytes: Vec<u8> = js_sys::Uint8Array::new(&field(&value, "bytes")).to_vec();
    let text = String::from_utf8(bytes).unwrap();
    assert!(text.starts_with("id,name,age,city"));
}

#[wasm_bindgen_test]
fn avro_inspection_and_typed_errors() {
    let inspection = as_json(inspect_avro("events.avro", EVENTS_AVRO).unwrap());
    assert_eq!(inspection["record_count"], 2);
    assert_eq!(inspection["fields"][2]["dtype"], "null | string");

    let error = inspect_avro("broken.avro", b"not an avro container").unwrap_err();
    assert_eq!(field(&error, "code").as_string().as_deref(), Some("avro-open"));
}

#[wasm_bindgen_test]
fn queries_and_prunes_over_the_boundary() {
    let query = r#"{"filter":{"type":"cmp","column":"age","op":"gt","value":{"kind":"int","value":30}}}"#;
    let result = as_json(query_parquet("people_snappy.parquet", PEOPLE_SNAPPY, query).unwrap());
    assert_eq!(result["matched_rows"], 2);
    assert_eq!(result["rows"][0][0], "3");

    let filter = r#"{"type":"cmp","column":"id","op":"gt","value":{"kind":"int","value":4}}"#;
    let prune = as_json(prune_row_groups(MULTI_ROW_GROUP, filter).unwrap());
    assert_eq!(prune["pruned"], 2);
    assert_eq!(prune["scanned"], 1);

    let export = r#"{"select":["name"],"filter":{"type":"cmp","column":"age","op":"gt","value":{"kind":"int","value":30}}}"#;
    let output = export_query(PEOPLE_SNAPPY, export, "csv").unwrap();
    let bytes: Vec<u8> = js_sys::Uint8Array::new(&field(&output, "bytes")).to_vec();
    assert_eq!(String::from_utf8(bytes).unwrap(), "name\nCarol\nDan\n");
}

#[wasm_bindgen_test]
fn parquet_to_json_over_the_boundary() {
    let output = parquet_to_json(PEOPLE_SNAPPY, "rows").unwrap();
    let bytes: Vec<u8> = js_sys::Uint8Array::new(&field(&output, "bytes")).to_vec();
    let value: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(value.as_array().unwrap().len(), 5);
    assert_eq!(value[0]["name"], "Alice");
    assert_eq!(field(&output, "rowCount").as_f64(), Some(5.0));
}

#[wasm_bindgen_test]
fn compares_parquet_schemas_over_the_boundary() {
    let diff = as_json(compare_parquet_schemas(SCHEMA_A, SCHEMA_B, "backward").unwrap());
    assert_eq!(diff["compatible"], true);
    assert_eq!(diff["added"][0]["name"], "email");

    let forward = as_json(compare_parquet_schemas(SCHEMA_A, SCHEMA_B, "forward").unwrap());
    assert_eq!(forward["compatible"], false);
}

#[wasm_bindgen_test]
fn profiles_over_the_boundary() {
    let result = as_json(profile_parquet(PROFILE, 0).unwrap());
    assert_eq!(result["total_rows"], 100);
    let columns = result["columns"].as_array().unwrap();
    let id = columns.iter().find(|column| column["name"] == "id").unwrap();
    assert_eq!(id["distinct"], 100);
    assert_eq!(id["min"], "0");
}

#[wasm_bindgen_test]
fn repairs_over_the_boundary() {
    let result = repair_parquet(DAMAGED, "skip").unwrap();
    assert_eq!(field(&result, "groupsTotal").as_f64(), Some(3.0));
    assert!(field(&result, "groupsRead").as_f64().unwrap() >= 1.0);
    assert!(field(&result, "groupsFailed").as_f64().unwrap() >= 1.0);

    let bytes: Vec<u8> = js_sys::Uint8Array::new(&field(&result, "bytes")).to_vec();
    let inspection = as_json(inspect_parquet("repaired.parquet", &bytes).unwrap());
    assert_eq!(
        inspection["row_count"].as_f64().unwrap(),
        field(&result, "rowsRecovered").as_f64().unwrap()
    );
}
