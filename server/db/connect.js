
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { createLocalModel } from './localEngine.js';

let useMongo = false;

export async function connectDB() {
  if (env.MONGODB_URI) {
    try {
      await mongoose.connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 5000,
      });

      useMongo = true;

      console.log('Connected to MongoDB via Mongoose');

      return true;
    } catch (err) {
      console.warn(
        'MongoDB connection failed, falling back to persistent local store:',
        err.message
      );

      useMongo = false;

      return false;
    }
  }

  useMongo = false;

  console.log('Database initialized with persistent local storage');

  return false;
}

export function isMongoConnected() {
  return useMongo;
}

export function getModel(name, schema) {
  // Register the model immediately with Mongoose.
  // This is important for populate() references such as ClassArm.
  const mongoModel =
    mongoose.models[name] || mongoose.model(name, schema);

  // Create the local storage model for fallback operation.
  const localModel = createLocalModel(name, schema);

  // Select the active model based on database connection status.
  return new Proxy(localModel, {
    get(target, prop) {
      const active = useMongo ? mongoModel : target;

      const val = active[prop];

      return typeof val === 'function'
        ? val.bind(active)
        : val;
    },
  });
}