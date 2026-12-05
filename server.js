const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

// Reemplaza con tu URL real de GitHub Pages
const ALLOWED_ORIGIN = "https://TU_USUARIO.github.io";

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite peticiones sin origin (ej. curl o pruebas locales) o desde tu GitHub Pages
      if (!origin || origin === ALLOWED_ORIGIN) {
        callback(null, true);
      } else {
        callback(new Error("Origen no permitido por CORS"));
      }
    },
  })
);

app.use(express.json());

// Estado en memoria de ejemplo
let latestState = {
  command: "IDLE",
  value: 0,
  updatedAt: new Date().toISOString(),
};

// Ruta de prueba / estado actual
app.get("/api/status", (req, res) => {
  res.json({
    ok: true,
    service: "render-backend",
    data: latestState,
  });
});

// Ruta para recibir datos o comandos desde GitHub Pages
app.post("/api/command", (req, res) => {
  const { command, value } = req.body;

  if (!command) {
    return res.status(400).json({
      ok: false,
      error: "El campo 'command' es obligatorio",
    });
  }

  latestState = {
    command: String(command),
    value: value ?? 0,
    updatedAt: new Date().toISOString(),
  };

  res.json({
    ok: true,
    message: "Comando recibido en Render",
    data: latestState,
  });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
