use arrow_array::RecordBatch;
use bytes::Bytes;
use parquet::arrow::arrow_reader::ParquetRecordBatchReaderBuilder;
use serde::Serialize;

use crate::parquet::{ensure_decode_budget, write_arrow_batches};
use crate::types::{err, EngineError, EngineResult};

#[derive(Debug, Clone, Serialize)]
pub struct RepairResult {
    /// Recovered data as a new Parquet file, or `None` when nothing was readable.
    pub bytes: Option<Vec<u8>>,
    pub policy: String,
    pub groups_total: usize,
    pub groups_read: usize,
    pub groups_failed: usize,
    pub rows_recovered: usize,
    pub rows_lost: usize,
}

/// Salvage a partially-corrupt Parquet file at **row-group** granularity.
///
/// The footer/metadata must be intact (arrow cannot recover without it). With
/// `policy = "skip"` bad row groups are skipped and the rest recovered; with
/// `policy = "stop"` the first bad row group aborts the repair.
pub fn repair_parquet(bytes: &[u8], policy: &str) -> EngineResult<RepairResult> {
    if policy != "skip" && policy != "stop" {
        return Err(EngineError::new(
            "repair-policy",
            format!("Unsupported policy: {policy}"),
        ));
    }

    let data = Bytes::copy_from_slice(bytes);
    let builder = ParquetRecordBatchReaderBuilder::try_new(data.clone()).map_err(|_| {
        EngineError::new(
            "repair-footer",
            "The file's metadata/footer is unreadable, so it cannot be repaired.",
        )
    })?;
    ensure_decode_budget(builder.metadata())?;
    let metadata = builder.metadata().clone();
    let schema = builder.schema().clone();
    let group_rows: Vec<usize> = metadata
        .row_groups()
        .iter()
        .map(|group| group.num_rows() as usize)
        .collect();
    let groups_total = group_rows.len();

    let mut recovered: Vec<RecordBatch> = Vec::new();
    let mut groups_read = 0usize;
    let mut groups_failed = 0usize;
    let mut rows_recovered = 0usize;
    let mut rows_lost = 0usize;

    for (index, &group_row_count) in group_rows.iter().enumerate() {
        match read_group(&data, index) {
            Ok(batches) => {
                groups_read += 1;
                rows_recovered += batches.iter().map(RecordBatch::num_rows).sum::<usize>();
                recovered.extend(batches);
            }
            Err(_) => {
                groups_failed += 1;
                rows_lost += group_row_count;
                if policy == "stop" {
                    return Err(EngineError::new(
                        "repair-failed",
                        format!("Row group {} failed to decode; repair stopped.", index + 1),
                    ));
                }
            }
        }
    }

    let output = if recovered.is_empty() {
        None
    } else {
        Some(write_arrow_batches(schema, &recovered, "snappy")?)
    };

    Ok(RepairResult {
        bytes: output,
        policy: policy.to_string(),
        groups_total,
        groups_read,
        groups_failed,
        rows_recovered,
        rows_lost,
    })
}

fn read_group(data: &Bytes, index: usize) -> EngineResult<Vec<RecordBatch>> {
    let reader = ParquetRecordBatchReaderBuilder::try_new(data.clone())
        .map_err(|error| err("parquet-open", error))?
        .with_row_groups(vec![index])
        .build()
        .map_err(|error| err("repair-read", error))?;
    let mut batches = Vec::new();
    for batch in reader {
        batches.push(batch.map_err(|error| err("repair-read", error))?);
    }
    Ok(batches)
}
