use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Command;
use sysinfo::System;
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct HardwareInfo {
    pub os: String,
    pub arch: String,
    pub cpu_brand: String,
    pub cpu_cores: usize,
    pub total_memory_gb: f64,
    pub available_memory_gb: f64,
    pub gpu_type: String,
    pub gpu_name: String,
    pub is_cuda_available: bool,
    pub is_mps_available: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModelDirInfo {
    pub current_path: String,
    pub is_default: bool,
    pub exists: bool,
}

/// Detects local hardware capabilities (NVIDIA CUDA on Windows, Apple Silicon Metal/MPS on macOS)
#[tauri::command]
pub fn detect_hardware() -> HardwareInfo {
    let mut sys = System::new_all();
    sys.refresh_all();

    let os_name = std::env::consts::OS.to_string();
    let arch_name = std::env::consts::ARCH.to_string();

    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Unknown CPU".to_string());
    let cpu_cores = sys.cpus().len();

    let total_memory_gb = (sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let available_memory_gb = (sys.available_memory() as f64) / (1024.0 * 1024.0 * 1024.0);

    let mut gpu_type = "CPU Mode".to_string();
    let mut gpu_name = "Standard CPU Processor".to_string();
    let mut is_cuda_available = false;
    let mut is_mps_available = false;

    #[cfg(target_os = "windows")]
    {
        // 1. Check for NVIDIA GPU via nvidia-smi
        if let Ok(output) = Command::new("nvidia-smi")
            .arg("--query-gpu=name,memory.total")
            .arg("--format=csv,noheader")
            .output()
        {
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !stdout.is_empty() {
                    gpu_type = "NVIDIA CUDA GPU".to_string();
                    gpu_name = stdout;
                    is_cuda_available = true;
                }
            }
        }

        // 2. Fallback to PowerShell Win32_VideoController if nvidia-smi didn't find a GPU
        if !is_cuda_available {
            if let Ok(output) = Command::new("powershell")
                .args(&["-NoProfile", "-Command", "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name"])
                .output()
            {
                if output.status.success() {
                    let stdout = String::from_utf8_lossy(&output.stdout);
                    let lines: Vec<&str> = stdout
                        .lines()
                        .map(|l| l.trim())
                        .filter(|l| !l.is_empty() && !l.contains("Microsoft Basic"))
                        .collect();
                    if !lines.is_empty() {
                        let mut chosen = lines[0];
                        for line in &lines {
                            let lower = line.to_lowercase();
                            if lower.contains("nvidia") || lower.contains("geforce") || lower.contains("rtx") || lower.contains("gtx") || lower.contains("amd") || lower.contains("radeon") {
                                chosen = line;
                                break;
                            }
                        }
                        gpu_name = chosen.to_string();
                        let lower_chosen = gpu_name.to_lowercase();
                        if lower_chosen.contains("nvidia") || lower_chosen.contains("geforce") || lower_chosen.contains("rtx") || lower_chosen.contains("gtx") {
                            gpu_type = "NVIDIA GPU".to_string();
                            is_cuda_available = true;
                        } else if lower_chosen.contains("amd") || lower_chosen.contains("radeon") {
                            gpu_type = "AMD GPU".to_string();
                        } else if lower_chosen.contains("intel") || lower_chosen.contains("uhd") || lower_chosen.contains("iris") {
                            gpu_type = "Intel Integrated".to_string();
                        } else {
                            gpu_type = "GPU".to_string();
                        }
                    }
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        // Apple Silicon M1/M2/M3/M4 have unified memory with MPS acceleration
        if arch_name == "aarch64" {
            gpu_type = "Apple Silicon MPS (Metal)".to_string();
            gpu_name = "Apple Neural Engine / GPU".to_string();
            is_mps_available = true;
        }
    }

    HardwareInfo {
        os: os_name,
        arch: arch_name,
        cpu_brand,
        cpu_cores,
        total_memory_gb: (total_memory_gb * 100.0).round() / 100.0,
        available_memory_gb: (available_memory_gb * 100.0).round() / 100.0,
        gpu_type,
        gpu_name,
        is_cuda_available,
        is_mps_available,
    }
}

/// Returns the platform-default model storage directory
#[tauri::command]
pub fn get_default_model_directory() -> String {
    #[cfg(target_os = "windows")]
    {
        let local_app_data = std::env::var("LOCALAPPDATA")
            .unwrap_or_else(|_| "C:\\Users\\Default\\AppData\\Local".to_string());
        let mut path = PathBuf::from(local_app_data);
        path.push("7rakni");
        path.push("models");
        path.to_string_lossy().to_string()
    }

    #[cfg(target_os = "macos")]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/Users/Shared".to_string());
        let mut path = PathBuf::from(home);
        path.push("Library");
        path.push("Application Support");
        path.push("7rakni");
        path.push("models");
        path.to_string_lossy().to_string()
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let home = std::env::var("HOME").unwrap_or_else(|_| "/tmp".to_string());
        let mut path = PathBuf::from(home);
        path.push(".local");
        path.push("share");
        path.push("7rakni");
        path.push("models");
        path.to_string_lossy().to_string()
    }
}

/// Opens the model directory in the OS file explorer
#[tauri::command]
pub fn open_model_directory(dir_path: Option<String>) -> Result<(), String> {
    let target = dir_path.unwrap_or_else(get_default_model_directory);
    let path = PathBuf::from(&target);

    if !path.exists() {
        std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            // Auto-launch the 7rakni Python engine sidecar
            use tauri_plugin_shell::ShellExt;

            // Check if port 8000 is already in use (common in dev mode or if crashed)
            // We can't easily check port in Rust here without extra crates, so we rely on Python to handle it or crash gracefully.

            match app.shell().sidecar("7rakni-engine") {
                Ok(cmd) => {
                    println!("[Bridge] Spawning 7rakni-engine sidecar...");
                    match cmd.spawn() {
                        Ok((mut rx, _child)) => {
                            tauri::async_runtime::spawn(async move {
                                use tauri_plugin_shell::process::CommandEvent;
                                while let Some(event) = rx.recv().await {
                                    match event {
                                        CommandEvent::Stdout(line) => {
                                            let out = String::from_utf8_lossy(&line);
                                            print!("[Engine] {}", out);
                                        }
                                        CommandEvent::Stderr(line) => {
                                            let err = String::from_utf8_lossy(&line);
                                            eprint!("[Engine ERR] {}", err);
                                        }
                                        CommandEvent::Error(e) => {
                                            eprintln!("[Engine Spawn Error] {e}");
                                            break;
                                        }
                                        CommandEvent::Terminated(status) => {
                                            println!("[Engine] Process terminated: {:?}", status);
                                            break;
                                        }
                                        _ => {}
                                    }
                                }
                            });
                        }
                        Err(e) => {
                            eprintln!("[Engine] Failed to spawn sidecar: {e}");
                        }
                    }
                }
                Err(e) => {
                    eprintln!("[Engine] Sidecar '7rakni-engine' not configured in tauri.conf.json: {e}");
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_hardware,
            get_default_model_directory,
            open_model_directory
        ])
        .run(tauri::generate_context!())
        .expect("error while running 7rakni tauri application");
}
