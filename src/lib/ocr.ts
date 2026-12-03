/**
 * Reads text from a photo in the browser. The text reader is loaded on first use,
 * so the rest of the app stays small. Nothing is uploaded to a server by this app.
 */
export async function ocrImage(file: File): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng')
  try {
    const { data } = await worker.recognize(file)
    return data.text
  } finally {
    await worker.terminate()
  }
}
