import { Schema, model, models, type Model } from "mongoose";

type CounterDoc = { _id: string; seq: number };
const schema = new Schema<CounterDoc>({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { versionKey: false });

export const Counter: Model<CounterDoc> = (models.Counter as Model<CounterDoc>) ?? model<CounterDoc>("Counter", schema);
