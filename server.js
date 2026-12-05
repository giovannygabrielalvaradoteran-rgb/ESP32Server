const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const app = express();
const PORT = process.env.PORT || 3000;
const ARDUINO_CLI = process.env.ARDUINO_CLI_BIN || "arduino-cli";

// Opcional: restringe a tu dominio real, por ejemplo "https://TU_USUARIO.github.io"
// Dejar en "*" permite probar desde cualquier origen mientras ajustas.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGIN === "*" || origin === ALLOWED_ORIGIN) {
        callback(null, true);
      } else {
        callback(new Error("Origen no permitido por CORS"));
      }
    },
  })
);

app.use(express.json({ limit: "2mb" }));

// Endpoint de salud para verificar que Render esta vivo
app.get("/", (req, res) => {
  res.json({ ok: true, service: "esp32-blockly-compiler" });
});

function findFileRecursive(dir, predicate) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFileRecursive(fullPath, predicate);
      if (found) return found;
    } else if (predicate(entry.name, fullPath)) {
      return fullPath;
    }
  }
  return null;
}

function getBootloaderOffset(fqbn) {
  const lower = String(fqbn || "").toLowerCase();
  // En ESP32-S3 y ESP32-C3 el bootloader ROM/flash suele iniciar en 0x0; en ESP32 clasico en 0x1000
  if (lower.includes("esp32s3") || lower.includes("esp32c3") || lower.includes("esp32c6") || lower.includes("esp32s2")) {
    return 0x0;
  }
  return 0x1000;
}

function collectEsp32Binaries(buildDir, fqbn) {
  const bootloaderPath = findFileRecursive(
    buildDir,
    (name) => name.endsWith(".bootloader.bin")
  );
  const partitionsPath = findFileRecursive(
    buildDir,
    (name) => name.endsWith(".partitions.bin")
  );
  // Evita .bootloader.bin, .partitions.bin y .merged.bin al buscar el binario de la aplicacion
  const appPath = findFileRecursive(
    buildDir,
    (name) =>
      name.endsWith(".ino.bin") ||
      (name.endsWith(".bin") &&
        !name.endsWith(".bootloader.bin") &&
        !name.endsWith(".partitions.bin") &&
        !name.endsWith(".merged.bin"))
  );

  if (!appPath) {
    throw new Error("No se encontro el archivo .bin compilado de la aplicacion.");
  }

  const files = [];
  const bootOffset = getBootloaderOffset(fqbn);

  if (bootloaderPath) {
    files.push({
      address: bootOffset,
      data: fs.readFileSync(bootloaderPath).toString("base64"),
    });
  }
  if (partitionsPath) {
    files.push({
      address: 0x8000,
      data: fs.readFileSync(partitionsPath).toString("base64"),
    });
  }
  files.push({
    address: 0x10000,
    data: fs.readFileSync(appPath).toString("base64"),
  });

  return files;
}

app.post("/compile", async (req, res) => {
  const { code, fqbn } = req.body || {};

  if (!code || typeof code !== "string" || !code.trim()) {
    return res.status(400).json({
      success: false,
      error: "Falta el codigo Arduino/ESP32 en el campo 'code'.",
    });
  }

  const boardFqbn = (typeof fqbn === "string" && fqbn.trim()) || "esp32:esp32:esp32";
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "esp32-build-"));
  const sketchName = "sketch_build";
  const sketchDir = path.join(tempRoot, sketchName);
  const sketchFile = path.join(sketchDir, `${sketchName}.ino`);
  const buildDir = path.join(tempRoot, "out");

  try {
    fs.mkdirSync(sketchDir, { recursive: true });
    fs.mkdirSync(buildDir, { recursive: true });
    fs.writeFileSync(sketchFile, code, "utf8");

    await execFileAsync(
      ARDUINO_CLI,
      [
        "compile",
        "--fqbn",
        boardFqbn,
        "--output-dir",
        buildDir,
        sketchFile,
      ],
      { timeout: 180000, maxBuffer: 10 * 1024 * 1024 }
    );

    const files = collectEsp32Binaries(buildDir, boardFqbn);

    return res.json({
      success: true,
      fqbn: boardFqbn,
      files,
    });
  } catch (err) {
    const details = err.stderr || err.stdout || err.message || "Error desconocido al compilar";
    return res.status(400).json({
      success: false,
      error: String(details).trim(),
    });
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch (_e) {}
  }
});

app.listen(PORT, () => {
  console.log(`Compilador ESP32 escuchando en el puerto ${PORT}`);
});
