"use client";

import React, { useState } from "react";

export default function Home() {
  const [files, setFiles] = useState<FileList | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false); // Added loading state

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFiles(e.target.files);
  };

  const handleUpload = async () => {
    if (!files || files.length === 0) {
      alert("Please select at least one file");
      return;
    }

    setIsLoading(true); // Start loading
  const results : any[]= [];

try {
  for (let i = 0; i < files.length; i++) {
    const formData = new FormData();
    formData.append("file", files[i]);

    const res = await fetch("http://localhost:3001/audio/upload", {
      method: "POST",
      body: formData,
    });

    if (res.ok) {
      const data = await res.json();
      results.push({ filename: files[i].name, ...data });
    } else {
      results.push({ filename: files[i].name, status: "error", message: "Upload failed" });
    }
  }

  setResult(results);
  setMessage(`${results.length} file(s) processed`);
} catch (err) {
  console.error(err);
  setMessage("Error connecting to backend");
} finally {
  setIsLoading(false);
}
   
  };

  return (
    <div style={{ padding: "2rem", textAlign: "center" }}>
      <h1>🎵 Audio Deduplication</h1>

      <input type="file" multiple onChange={handleFilesChange} />
      <button onClick={handleUpload} style={{ marginLeft: "1rem" }}>
        {isLoading ? "Uploading..." : "Upload"}
      </button>

      {message && <p style={{ marginTop: "1rem" }}>{message}</p>}

      {result && (
        <div style={{ marginTop: "1rem" }}>
          <h2>Backend Response:</h2>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}