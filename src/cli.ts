import { compare } from "./index.js";

interface CliIo { stdout: string; stderr: string }

export async function runCli(args: string[], io: CliIo): Promise<number> {
  io.stdout = "";
  io.stderr = "";
  if (args[0] !== "compare") {
    io.stderr = "ERROR CLI_USAGE\n";
    return 3;
  }
  const options = new Map<string, string>();
  const allowed = new Set(["--root", "--baseline", "--candidate", "--out-dir", "--consumers"]);
  for (let index = 1; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key || !allowed.has(key) || options.has(key) || !value || value.startsWith("--")) {
      io.stderr = "ERROR CLI_USAGE\n";
      return 3;
    }
    options.set(key, value);
  }
  const root = options.get("--root");
  const baseline = options.get("--baseline");
  const candidate = options.get("--candidate");
  const outDir = options.get("--out-dir");
  const consumers = options.get("--consumers");
  if (!root || !baseline || !candidate || !outDir) {
    io.stderr = "ERROR CLI_USAGE\n";
    return 3;
  }
  const result = await compare({
    root, baseline, candidate, outDir,
    ...(consumers ? { consumers } : {})
  });
  if (result.exitCode === 3) io.stderr = `ERROR ${result.errorCode}\n`;
  else io.stdout = `${JSON.stringify(result.report)}\n`;
  return result.exitCode;
}
