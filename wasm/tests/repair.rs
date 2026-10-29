#![cfg(not(target_arch = "wasm32"))]

use std::sync::Arc;

use arrow_array::{Int64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use parquet::arrow::ArrowWriter;
use parquet::basic::Compression;
use parquet::file::properties::WriterProperties;

use dataengutils_engine::parquet::inspect_parquet;
use dataengutils_engine::repair::repair_parquet;

const DAMAGED: &str = "damaged.parquet";

fn bytes(name: &str) -> Vec<u8> {
    std::fs::read(format!("../e2e/fixtures/parquet/{name}"))
        .unwrap_or_else(|error| panic!("fixture {name}: {error}"))
}

/// 6 rows in three row groups of 2, snappy-compressed.
fn valid_three_groups() -> Vec<u8> {
    let schema = Schema::new(vec![
        Field::new("id", DataType::Int64, false),
        Field::new("label", DataType::Utf8, true),
    ]);
    let batch = RecordBatch::try_new(
        Arc::new(schema.clone()),
        vec![
            Arc::new(Int64Array::from(vec![1, 2, 3, 4, 5, 6])),
            Arc::new(StringArray::from(vec!["a", "b", "c", "d", "e", "f"])),
        ],
    )
    .unwrap();
    let mut buffer = Vec::new();
    let mut writer = ArrowWriter::try_new(
        &mut buffer,
        Arc::new(schema),
        Some(
            WriterProperties::builder()
                .set_compression(Compression::SNAPPY)
                .set_max_row_group_row_count(Some(2))
                .build(),
        ),
    )
    .unwrap();
    writer.write(&batch).unwrap();
    writer.close().unwrap();
    buffer
}

/// Writes `damaged.parquet`: a valid three-group file with a span of the first
/// row group's data overwritten (footer left intact).
#[test]
#[ignore = "regenerates the damaged repair fixture on demand"]
fn generate_repair_fixture() {
    let mut data = valid_three_groups();
    let end = (4 + 100).min(data.len() - 64);
    for byte in &mut data[4..end] {
        *byte = 0xFF;
    }
    std::fs::write(format!("../e2e/fixtures/parquet/{DAMAGED}"), data).unwrap();
}

#[test]
fn skip_recovers_readable_row_groups() {
    let result = repair_parquet(&bytes(DAMAGED), "skip").unwrap();
    assert_eq!(result.groups_total, 3);
    assert!(result.groups_read >= 1, "at least one group should recover");
    assert!(result.groups_failed >= 1, "corrupted groups should fail");
    assert_eq!(result.groups_read + result.groups_failed, 3);
    assert!(result.rows_recovered > 0);
    assert!(result.rows_lost > 0);

    let output = result.bytes.expect("recovered bytes");
    let inspection = inspect_parquet("repaired.parquet", &output).unwrap();
    assert_eq!(inspection.row_count, result.rows_recovered);
}

#[test]
fn stop_policy_errors_on_first_bad_group() {
    let error = repair_parquet(&bytes(DAMAGED), "stop").unwrap_err();
    assert_eq!(error.code, "repair-failed");
}

#[test]
fn intact_file_is_fully_recovered() {
    let result = repair_parquet(&bytes("people_snappy.parquet"), "skip").unwrap();
    assert_eq!(result.groups_failed, 0);
    assert_eq!(result.groups_read, result.groups_total);
    assert_eq!(result.rows_lost, 0);
}

#[test]
fn rejects_unknown_policy() {
    let error = repair_parquet(&bytes("people_snappy.parquet"), "nope").unwrap_err();
    assert_eq!(error.code, "repair-policy");
}
