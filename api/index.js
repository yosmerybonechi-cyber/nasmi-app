import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

app.post("/api/ia", async (req, res) => {
    try {
        const { historial } = req.body;

        if (!historial || historial.length === 0) {
            return res.status(400).json({ respuesta: "Sin historial" });
        }

        const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            max_tokens: 60,
            temperature: 0.6,
            messages: [
                {
                    role: "system",
                    content: "Responde en máximo 2 o 3 frases. Sé directo, firme y con continuidad. No empieces desde cero. No uses listas ni lenguaje médico. Siempre conecta con lo que el usuario dijo antes."
                },
                ...historial.map(msg => ({
                    role: msg.tipo === "user" ? "user" : "assistant",
                    content: msg.texto
                }))
            ]
        });

        res.json({
            respuesta: completion.choices[0].message.content
        });

    } catch (error) {
        console.error("ERROR IA:", error);
        res.status(500).json({ respuesta: "Error IA" });
    }
});

app.get("/api/ia", (req, res) => {
    res.send("Backend funcionando en Vercel");
});

let listas = {};

app.get("/api/compras/:id", (req, res) => {
    const id = req.params.id;
    res.json(listas[id] || []);
});

app.post("/api/compras/:id", (req, res) => {
    const id = req.params.id;
    const { lista } = req.body;

    listas[id] = lista;
    res.json({ ok: true });
});

export default app;
