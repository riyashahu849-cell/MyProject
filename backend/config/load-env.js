import dotenv from 'dotenv';

let loaded = false;

export function loadEnv() {
  if (!loaded) {
    dotenv.config({ quiet: true });
    loaded = true;
  }
  return process.env;
}
