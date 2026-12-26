import express from "express";

export const jsonBody = express.json({ limit: "100kb" });
export const imageBody = express.json({ limit: "12mb" });
