use base64::{engine::general_purpose::STANDARD, Engine};
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use flate2::Compression;
use std::io::{Read, Write};
use tauri::command;

#[command]
pub async fn gzip_compress(input: String) -> Result<String, String> {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
    encoder
        .write_all(input.as_bytes())
        .map_err(|e| e.to_string())?;
    let compressed = encoder.finish().map_err(|e| e.to_string())?;
    Ok(STANDARD.encode(&compressed))
}

#[command]
pub async fn gzip_decompress(input: String) -> Result<String, String> {
    let bytes = STANDARD
        .decode(input.trim().as_bytes())
        .map_err(|e| format!("Invalid base64 input: {e}"))?;
    let mut decoder = GzDecoder::new(&bytes[..]);
    let mut result = String::new();
    decoder
        .read_to_string(&mut result)
        .map_err(|e| format!("Gzip decompression failed: {e}"))?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn gzip_round_trips() {
        let input = "hello gzip world, with unicode 🚀 and repeats repeats repeats";
        let compressed = gzip_compress(input.to_string()).await.unwrap();
        let decompressed = gzip_decompress(compressed).await.unwrap();
        assert_eq!(decompressed, input);
    }

    #[tokio::test]
    async fn gzip_decompress_rejects_garbage() {
        let err = gzip_decompress("!!!not base64!!!".to_string())
            .await
            .unwrap_err();
        assert!(err.contains("Invalid base64"), "got: {err}");
    }
}
