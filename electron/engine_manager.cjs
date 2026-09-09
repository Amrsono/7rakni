/**
 * 7rakni Local Engine Supervisor
 * Automatically spawns, monitors health, and terminates the Python AI backend process.
 */

const { spawn, execSync } = require('child_process');
const path = require('path');
const http = require('http');
const fs = require('fs');

class EngineManager {
  constructor(options = {}) {
    this.port = options.port || 8000;
    this.projectRoot = options.projectRoot || path.join(__dirname, '..');
    this.engineScript = path.join(this.projectRoot, 'local_engine.py');
    this.process = null;
    this.status = 'stopped'; // 'stopped' | 'starting' | 'running' | 'error'
    this.logListeners = [];
    this.statusListeners = [];
    this.recentLogs = [];
  }

  onLog(listener) {
    this.logListeners.push(listener);
  }

  onStatusChange(listener) {
    this.statusListeners.push(listener);
  }

  _setStatus(status, error = null) {
    this.status = status;
    const payload = { status, port: this.port, error: error ? String(error) : null };
    this.statusListeners.forEach((fn) => fn(payload));
  }

  _appendLog(logLine) {
    const text = logLine.toString();
    this.recentLogs.push(text);
    if (this.recentLogs.length > 200) this.recentLogs.shift();
    this.logListeners.forEach((fn) => fn(text));
  }

  findEngineExecutable() {
    // Priority 1: compiled PyInstaller binary
    const binaryName = process.platform === 'win32' ? '7rakni-engine.exe' : '7rakni-engine';

    const candidates = [
      // Dev paths
      path.join(this.projectRoot, 'dist', binaryName),
      path.join(this.projectRoot, binaryName),
      // Packaged app paths (Electron extraResources)
      path.join(process.resourcesPath, binaryName),
      path.join(path.dirname(process.execPath), 'resources', binaryName),
      // Next to the executable
      path.join(path.dirname(process.execPath), binaryName)
    ];

    for (const bin of candidates) {
      if (fs.existsSync(bin)) {
        return bin;
      }
    }
    return null;
  }

  findPythonExecutable() {
    // Check local virtual environments first
    const venvPaths = [
      path.join(this.projectRoot, 'venv', 'Scripts', 'python.exe'),
      path.join(this.projectRoot, '.venv', 'Scripts', 'python.exe'),
      path.join(this.projectRoot, 'env', 'Scripts', 'python.exe'),
      path.join(this.projectRoot, 'venv', 'bin', 'python3'),
      path.join(this.projectRoot, '.venv', 'bin', 'python3'),
      path.join(this.projectRoot, 'env', 'bin', 'python3'),
      path.join(this.projectRoot, 'venv', 'bin', 'python'),
      path.join(this.projectRoot, '.venv', 'bin', 'python')
    ];

    for (const vp of venvPaths) {
      if (fs.existsSync(vp)) {
        return vp;
      }
    }

    // Check system python
    const candidateCommands = process.platform === 'win32'
      ? ['python', 'py -3.11', 'py -3.10', 'py', 'python3']
      : ['python3', 'python', '/opt/homebrew/bin/python3', '/usr/local/bin/python3'];

    for (const cmd of candidateCommands) {
      try {
        const out = execSync(`${cmd} -c "import sys; print(sys.executable)"`, {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 2000
        }).trim();
        if (out && fs.existsSync(out)) {
          return out;
        }
      } catch (err) {
        // try next
      }
    }

    return process.platform === 'win32' ? 'python' : 'python3'; // Fallback
  }

  async checkHealth() {
    return new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${this.port}/health`, { timeout: 1500 }, (res) => {
        if (res.statusCode === 200) {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            try {
              resolve({ ok: true, data: JSON.parse(data) });
            } catch {
              resolve({ ok: true });
            }
          });
        } else {
          resolve({ ok: false });
        }
      });
      req.on('error', () => resolve({ ok: false }));
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false });
      });
    });
  }

  async installRequirements(pythonExe) {
    const setupScript = path.join(this.projectRoot, 'setup-deps.bat');
    const bundledSetupScript = path.join(process.resourcesPath, 'setup-deps.bat');
    const requirementsFile = path.join(this.projectRoot, 'requirements-local.txt');
    const bundledRequirementsFile = path.join(process.resourcesPath, 'requirements-local.txt');

    let activeSetupScript = fs.existsSync(setupScript) ? setupScript : (fs.existsSync(bundledSetupScript) ? bundledSetupScript : null);

    if (activeSetupScript && process.platform === 'win32') {
      this._appendLog('[EngineManager] Running dependency setup via ' + activeSetupScript);
      return new Promise((resolve) => {
        const setup = spawn('cmd.exe', ['/c', activeSetupScript], {
          cwd: path.dirname(activeSetupScript),
          windowsHide: false
        });
        setup.on('close', resolve);
      });
    }

    let activeReqFile = fs.existsSync(requirementsFile) ? requirementsFile : (fs.existsSync(bundledRequirementsFile) ? bundledRequirementsFile : null);
    if (!activeReqFile) {
      this._appendLog('[EngineManager] requirements-local.txt not found, skipping auto-install.');
      return;
    }
  }

  async start() {
    // First, kill any old or orphaned engine processes on this port
    if (process.platform === 'win32') {
      try {
        const portCheck = execSync(`netstat -ano | findstr :${this.port}`, { windowsHide: true }).toString();
        const pids = portCheck.split('\n').map(line => line.trim().split(/\s+/).pop()).filter(Boolean);
        pids.forEach(pid => {
          if (pid !== '0') execSync(`taskkill /pid ${pid} /T /F`, { windowsHide: true });
        });
        this._appendLog('[EngineManager] Cleared existing processes on port ' + this.port);
      } catch (e) {
        // ignore errors if port is already free
      }
    } else {
      try {
        const pids = execSync(`lsof -ti tcp:${this.port}`).toString().trim().split('\n').filter(Boolean);
        pids.forEach(pid => {
          try { execSync(`kill -9 ${pid}`); } catch (err) {}
        });
        if (pids.length > 0) this._appendLog('[EngineManager] Cleared existing processes on port ' + this.port);
      } catch (e) {
        // ignore
      }
    }

    this._setStatus('starting');

    // Check if python is available and if local_engine.py is newer than the compiled binary
    const pythonExe = this.findPythonExecutable();
    const engineBin = this.findEngineExecutable();
    let spawnCmd, spawnArgs;

    let usePython = false;
    if (fs.existsSync(this.engineScript) && pythonExe && pythonExe !== 'python') {
      if (!engineBin) {
        usePython = true;
      } else {
        try {
          const scriptMtime = fs.statSync(this.engineScript).mtimeMs;
          const binMtime = fs.statSync(engineBin).mtimeMs;
          if (scriptMtime > binMtime) {
            usePython = true;
            this._appendLog(`[EngineManager] local_engine.py is newer than compiled binary, using Python runtime.`);
          }
        } catch (e) {
          // ignore
        }
      }
    }

    if (!usePython && engineBin) {
      this._appendLog(`[EngineManager] Found compiled engine binary: ${engineBin}`);
      spawnCmd = engineBin;
      spawnArgs = [];
    } else if (pythonExe) {
      this._appendLog(`[EngineManager] Spawning Python script with ${pythonExe}: ${this.engineScript}`);
      spawnCmd = pythonExe;
      spawnArgs = [this.engineScript];
    } else if (engineBin) {
      this._appendLog(`[EngineManager] Falling back to compiled binary: ${engineBin}`);
      spawnCmd = engineBin;
      spawnArgs = [];
    } else {
      this._appendLog(`[EngineManager] Error: Neither Python nor compiled engine binary found.`);
      this._setStatus('error', 'No Python or engine binary found');
      return false;
    }

    try {
      this.process = spawn(spawnCmd, spawnArgs, {
        cwd: this.projectRoot,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
          PORT: String(this.port)
        },
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      this.process.stdout.on('data', (data) => {
        this._appendLog(data);
      });

      this.process.stderr.on('data', (data) => {
        this._appendLog(`[Engine STDERR] ${data}`);
      });

      this.process.on('close', (code) => {
        this._appendLog(`[EngineManager] Engine process exited with code ${code}`);
        this.process = null;
        this._setStatus('stopped');
      });

      this.process.on('error', (err) => {
        this._appendLog(`[EngineManager Error] ${err.message}`);
        this._setStatus('error', err.message);
      });

      // Poll until engine responds to health check (up to 40 seconds)
      const maxRetries = 80;
      for (let i = 0; i < maxRetries; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const health = await this.checkHealth();
        if (health.ok) {
          this._setStatus('running');
          this._appendLog(`[EngineManager] 7rakni Local Engine is online and ready at http://127.0.0.1:${this.port}`);
          return true;
        }
      }

      this._appendLog('[EngineManager] Engine took too long to respond, but process is still running.');
      return false;
    } catch (err) {
      this._setStatus('error', err.message);
      this._appendLog(`[EngineManager Launch Failure] ${err.message}`);
      return false;
    }
  }

  stop() {
    if (this.process) {
      this._appendLog('[EngineManager] Stopping local engine process...');
      try {
        if (process.platform === 'win32') {
          execSync(`taskkill /pid ${this.process.pid} /T /F`, { windowsHide: true });
        } else {
          this.process.kill('SIGTERM');
        }
      } catch (e) {
        // ignore if already dead
      }
      this.process = null;
    }
    this._setStatus('stopped');
  }
}

module.exports = EngineManager;
