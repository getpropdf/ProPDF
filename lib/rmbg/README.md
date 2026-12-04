# RMBG-1.4 background-removal model (used by ProPDF › Remove Background › Photo mode)

`briaai-1.onnx` … `briaai-5.onnx` are the five parts (9 MB each, split so each file is
under GitHub's 25 MB browser-upload limit) of BRIA AI's **RMBG-1.4** model, quantized
ONNX (44.4 MB total). ProPDF joins them in the browser and runs the model **locally**
with onnxruntime-web — photos are never uploaded.

Source: https://huggingface.co/briaai/RMBG-1.4 (parts as published in the npm package
`@rmbg/model-briaai@0.0.1`).

**Licence:** "bria-rmbg-1.4" — free for **non-commercial** use. Commercial use requires a
licence from BRIA AI (https://bria.ai). The rest of ProPDF is MIT-licensed.
