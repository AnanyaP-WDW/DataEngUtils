#![cfg(not(target_arch = "wasm32"))]

use std::sync::Arc;

use arrow_array::{ArrayRef, BooleanArray, Float64Array, Int64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use parquet::arrow::ArrowWriter;
use parquet::file::properties::WriterProperties;

use dataengutils_engine::profile::{profile_parquet, ColumnProfile};

const PROFILE: &str = "profile.parquet";

fn bytes(name: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/parquet/{name}"))
        .unwrap_or_else(|error| panic!("fixture {name}: {error}"))
}

/// Regenerates profiler.parquet: 100 rows of
///   id 0..99, category = i%3 -> {a,b,c}, score = i, active = i%2==0,
///   note = "n{i}" except null when i%10==0 (10 nulls).
#[test]
#[ignore = "regenerates the profiler fixture on demand"]
fn generate_profile_fixture() {
    let rows: Vec<i64> = (0..100).collect();
    let categories: Vec<String> = rows
        .iter()
        .map(|i| ["a", "b", "c"][(*i % 3) as usize].to_string())
        .collect();
    let scores: Vec<f64> = rows.iter().map(|i| *i as f64).collect();
    let actives: Vec<bool> = rows.iter().map(|i| i % 2 == 0).collect();
    let notes: Vec<Option<String>> = rows
        .iter()
        .map(|i| (i % 10 != 0).then(|| format!("n{i}")))
        .collect();

    let schema = Schema::new(vec![
        Field::new("id", DataType::Int64, false),
        Field::new("category", DataType::Utf8, false),
        Field::new("score", DataType::Float64, false),
        Field::new("active", DataType::Boolean, false),
        Field::new("note", DataType::Utf8, true),
    ]);
    let columns: Vec<ArrayRef> = vec![
        Arc::new(Int64Array::from(rows)),
        Arc::new(StringArray::from(categories)),
        Arc::new(Float64Array::from(scores)),
        Arc::new(BooleanArray::from(actives)),
        Arc::new(StringArray::from(notes)),
    ];

    let batch = RecordBatch::try_new(Arc::new(schema.clone()), columns).unwrap();
    let path = format!("../e2e/fixtures/parquet/{PROFILE}");
    let mut writer = ArrowWriter::try_new(
        std::fs::File::create(&path).unwrap(),
        Arc::new(schema),
        Some(WriterProperties::builder().build()),
    )
    .unwrap();
    writer.write(&batch).unwrap();
    writer.close().unwrap();
}

fn column<'a>(columns: &'a [ColumnProfile], name: &str) -> &'a ColumnProfile {
    columns.iter().find(|column| column.name == name).unwrap()
}

#[test]
fn profiles_numeric_columns() {
    let result = profile_parquet(&bytes(PROFILE), 0).unwrap();
    assert_eq!(result.total_rows, 100);
    assert!(!result.sampled);

    let id = column(&result.columns, "id");
    assert_eq!(id.count, 100);
    assert_eq!(id.null_count, 0);
    assert_eq!(id.distinct, Some(100));
    assert_eq!(id.min.as_deref(), Some("0"));
    assert_eq!(id.max.as_deref(), Some("99"));
    assert_eq!(id.mean, Some(49.5));
    let histogram = id.histogram.as_ref().unwrap();
    assert_eq!(histogram.bins.iter().sum::<usize>(), 100);
}

#[test]
fn profiles_string_columns_with_top_values() {
    let result = profile_parquet(&bytes(PROFILE), 0).unwrap();
    let category = column(&result.columns, "category");
    assert_eq!(category.distinct, Some(3));
    assert_eq!(category.min.as_deref(), Some("a"));
    assert_eq!(category.max.as_deref(), Some("c"));
    let top = category.top_values.as_ref().unwrap();
    assert_eq!(top[0].value, "a");
    assert_eq!(top[0].count, 34);
}

#[test]
fn profiles_booleans() {
    let result = profile_parquet(&bytes(PROFILE), 0).unwrap();
    let active = column(&result.columns, "active");
    assert_eq!(active.distinct, Some(2));
    let top = active.top_values.as_ref().unwrap();
    assert_eq!(top[0].count, 50);
    assert_eq!(top[1].count, 50);
}

#[test]
fn counts_nulls_and_distinct() {
    let result = profile_parquet(&bytes(PROFILE), 0).unwrap();
    let note = column(&result.columns, "note");
    assert_eq!(note.null_count, 10);
    assert_eq!(note.null_percent, 10.0);
    assert_eq!(note.distinct, Some(90));
}

#[test]
fn samples_when_capped() {
    let result = profile_parquet(&bytes(PROFILE), 10).unwrap();
    assert!(result.sampled);
    assert_eq!(result.sampled_rows, 10);
    assert_eq!(result.total_rows, 100);
    // ids 0..9 are distinct, so the sample sees 10 distinct values.
    assert_eq!(column(&result.columns, "id").distinct, Some(10));
}

fn write_float_parquet(values: Vec<f64>) -> Vec<u8> {
    let schema = Arc::new(Schema::new(vec![Field::new("x", DataType::Float64, false)]));
    let batch = RecordBatch::try_new(
        schema.clone(),
        vec![Arc::new(Float64Array::from(values)) as ArrayRef],
    )
    .unwrap();
    let mut buffer = Vec::new();
    let mut writer = ArrowWriter::try_new(&mut buffer, schema, None).unwrap();
    writer.write(&batch).unwrap();
    writer.close().unwrap();
    buffer
}

#[test]
fn numeric_stddev_avoids_catastrophic_cancellation_and_nan_poisoning() {
    let high_offset = write_float_parquet(vec![1e9 + 1.0, 1e9 + 2.0, 1e9 + 3.0]);
    let result = profile_parquet(&high_offset, 0).unwrap();
    let x = column(&result.columns, "x");
    let stddev = x.stddev.expect("stddev present");
    let expected = (2.0_f64 / 3.0).sqrt();
    assert!(
        (stddev - expected).abs() < 1e-6,
        "expected stddev ~{expected}, got {stddev}"
    );

    let with_nan = write_float_parquet(vec![1.0, f64::NAN, 3.0, f64::INFINITY]);
    let nan_result = profile_parquet(&with_nan, 0).unwrap();
    let nx = column(&nan_result.columns, "x");
    assert_eq!(nx.mean, Some(2.0));
    assert_eq!(nx.stddev, Some(1.0));
    assert_eq!(nx.histogram.as_ref().unwrap().bins.iter().sum::<usize>(), 2);
}
