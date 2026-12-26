import mongoose from "mongoose";
import { checkEnvironment, ENV } from "../lib/env.js";
import { prepareDatabase } from "../lib/prepareDatabase.js";

checkEnvironment();
mongoose.set("autoIndex", false);
await mongoose.connect(ENV.MONGO_URI);
await prepareDatabase();
await mongoose.disconnect();
