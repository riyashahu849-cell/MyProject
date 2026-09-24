# Load Balancer Simulation - Windows Student Setup

This is a local college project for learning and comparing load-balancing algorithms. It includes:

- Round Robin
- Weighted Round Robin
- Least Connections
- Least Response Time
- IP Hash
- Seeded Random
- Seven repeatable traffic scenarios
- Deterministic simulation and measured localhost HTTP modes
- Live request routing, server health, per-server totals, and realtime charts
- Algorithm comparison, run history, and JSON/CSV export
- MySQL support by default, with optional PostgreSQL support

Everything runs locally on `127.0.0.1`. The application does not need a public server or cloud account.

## 1. Windows requirements

- Windows 10 or Windows 11
- PowerShell
- Internet access during the first setup for npm packages or `winget`
- Node.js 22 or newer; Node.js 24 is recommended
- MySQL 8 running locally on port `3306`
- The MySQL root password for the one-time database setup

The setup script can install missing Node.js and MySQL tools with `winget`. If it installs a program, reopen PowerShell and run the setup script again so the updated `PATH` is available.

## 2. Extract the project

Extract the complete project to a short local path, for example:

```text
C:\Projects\LBS
```

Using a normal local folder is recommended. A OneDrive folder can introduce file-locking or synchronization delays.

The shared project intentionally does not contain:

- `node_modules`
- `.env`
- compiled frontend output
- test/browser output
- runtime PID and log files

These are generated separately on each student's computer.

## 3. Open PowerShell in the project

In File Explorer, open the extracted `lbs-app` folder, click the address bar, type `powershell`, and press Enter.

The PowerShell prompt must be located in the folder containing `package.json`.

Confirm this with:

```powershell
Get-ChildItem package.json
```

## 4. Allow the setup script for this PowerShell window

This command must be run in **PowerShell**, not Command Prompt. A PowerShell prompt normally begins with `PS`, for example:

```text
PS C:\Projects\LBS\lbs-app>
```

Use the full command:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```

Confirm it worked:

```powershell
Get-ExecutionPolicy -Scope Process
```

The expected result is:

```text
Bypass
```

The command may complete without printing anything; that is normal. It changes the policy only for the current PowerShell window, does not permanently change Windows, and normally does not require Administrator access.

If `Set-ExecutionPolicy` fails but the computer does not have an administrator-enforced Group Policy, run the setup script directly in a temporary bypassed PowerShell process:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\infra\software\provision\local\windows\setup.ps1"
```

If this direct command completes the setup, continue with the start instructions. Do not run `setup.ps1` a second time unnecessarily.

## 5. Run the automatic setup

```powershell
.\infra\software\provision\local\windows\setup.ps1
```

The setup script:

1. Checks Node.js and npm.
2. Creates a machine-specific `.env` using free localhost ports.
3. Installs the packages from `package.json`.
4. Checks or installs the selected database tools.
5. Starts the MySQL Windows service when possible.
6. Requests the MySQL root password when required.
7. Creates the `lbs_app` database and the restricted `lbs_app` application user.
8. Runs database migrations and seed data.
9. Verifies Node.js, ports, configuration, and database connectivity.

The root password is used only during setup. The application runs with the local `lbs_app` database account, not as MySQL root.

If Node.js or MySQL is installed during this command, the script will ask you to reopen PowerShell. Reopen it in the project folder, run the execution-policy command again, and rerun `setup.ps1`.

If Windows refuses to start the MySQL service, open PowerShell as Administrator for the initial setup.

## 6. Start the application

```powershell
.\infra\software\runtime\local\windows\start.ps1
```

The script starts the API, frontend, educational gateway, and worker processes. It waits until both the API and UI are ready, then prints their addresses.

The normal addresses are:

```text
UI:  http://127.0.0.1:5173
API: http://127.0.0.1:3000/api/health
```

If those ports were already occupied, setup may select another local port set. Always use the UI address printed by `start.ps1`.

Open the printed UI address in Chrome, Edge, or Firefox.

## 7. Stop or restart the application

Stop all processes owned by this project:

```powershell
.\infra\software\runtime\local\windows\stop.ps1
```

Start it again:

```powershell
.\infra\software\runtime\local\windows\start.ps1
```

The start command writes local diagnostic output to:

```text
.lbs-runtime.log
.lbs-runtime-error.log
```

These files are local artifacts and should not be included when sharing the project again.

## 8. Daily use after the first setup

The setup script is normally required only once. On later days, students do not need to reinstall npm packages, recreate the database, or rerun migrations and seeds just to open the application.

Use this routine each day:

### Step 1: Make sure MySQL is running

Press `Windows + R`, enter:

```text
services.msc
```

Find the service whose name begins with `MySQL`. Start it if it is stopped.

If MySQL is already running, continue to the next step.

### Step 2: Open PowerShell in the project folder

Open the extracted `lbs-app` folder in File Explorer, click the address bar, type `powershell`, and press Enter.

Confirm PowerShell is in the correct folder:

```powershell
Get-ChildItem package.json
```

### Step 3: Allow local scripts for this PowerShell window

This may be required each time a new PowerShell window is opened:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```

### Step 4: Start the application

```powershell
.\infra\software\runtime\local\windows\start.ps1
```

Wait until the script prints the UI and API addresses. Open the printed UI address in a browser.

The normal UI address is:

```text
http://127.0.0.1:5173
```

The actual port can be different if setup selected another free port, so prefer the address printed by the start script.

If the script reports that LBS is already running, open the existing UI address instead of starting another copy.

### Step 5: Use the application

Students can now:

- Start deterministic simulations from **Live simulation**.
- Run measured localhost HTTP simulations.
- Fail and recover workers during HTTP runs.
- Compare algorithms using the same workload.
- Review saved results under **Run history**.
- Read the algorithm and scenario explanations under **About**.

### Step 6: Stop the application when finished

Return to PowerShell and run:

```powershell
.\infra\software\runtime\local\windows\stop.ps1
```

Stopping through this script closes the API, frontend, gateway, and worker processes owned by the project.

### Daily commands summary

```powershell
# Open PowerShell in the project folder
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\infra\software\runtime\local\windows\start.ps1

# Open the UI address printed above.

# At the end of the session:
.\infra\software\runtime\local\windows\stop.ps1
```

Do not run these commands every day unless they are specifically needed:

```powershell
# First installation or dependency update only
npm install

# First database setup or newly added migration only
npm run db:migrate
npm run db:seed

# Destructive reset only; this removes existing project data
npm run db:reset -- --yes
```

If the project files are updated by the instructor, run:

```powershell
npm install
npm run db:migrate
npm run db:seed
npm run verify
```

Then return to the normal daily start/stop routine.

### Foreground development alternative

Instead of the Windows start script, a student can run:

```powershell
npm run dev
```

Keep that PowerShell window open while using the application. Press `Ctrl + C` to stop it.

Use either `start.ps1`/`stop.ps1` or `npm run dev`; do not start both at the same time.

## 9. Confirm the application is working

After opening the UI:

1. Open **Live simulation**.
2. Keep **Round Robin**, **Steady traffic**, and **Deterministic simulation** selected.
3. Click **Start run**.
4. Confirm requests move through the routing topology.
5. Confirm the final summary lists the requests served by every server.
6. Confirm the active-request and completed-request server curves contain one line per server.
7. Open **Compare** and run a comparison with at least two algorithms.
8. Open **Run history** and confirm the completed runs were saved.

To demonstrate real localhost routing:

1. Return to **Live simulation**.
2. Select **Measured localhost HTTP** mode.
3. Start a run.
4. Use **Fail** and **Recover** on a worker.
5. Observe the health events, retry behavior, and continued request routing.

## 10. Useful verification commands

Run these from the project folder:

```powershell
npm run db:check
npm run verify
npm run build
npm run test:unit
```

Run the complete test suite:

```powershell
npm test
```

Run the browser test after the database has been prepared:

```powershell
npx playwright install chromium
npm run test:e2e
```

## 11. Manual setup alternative

Use this only if the automatic PowerShell setup cannot complete.

Install Node.js 22+ and MySQL 8, then open PowerShell in the project folder:

```powershell
Copy-Item .env.example .env
npm ci
```

Create the local database and user:

```powershell
mysql --protocol=tcp -h 127.0.0.1 -u root -p
```

At the MySQL prompt, run:

```sql
CREATE DATABASE IF NOT EXISTS lbs_app;
CREATE USER IF NOT EXISTS 'lbs_app'@'localhost' IDENTIFIED BY 'lbs_local_dev';
CREATE USER IF NOT EXISTS 'lbs_app'@'127.0.0.1' IDENTIFIED BY 'lbs_local_dev';
ALTER USER 'lbs_app'@'localhost' IDENTIFIED BY 'lbs_local_dev';
ALTER USER 'lbs_app'@'127.0.0.1' IDENTIFIED BY 'lbs_local_dev';
GRANT ALL PRIVILEGES ON lbs_app.* TO 'lbs_app'@'localhost';
GRANT ALL PRIVILEGES ON lbs_app.* TO 'lbs_app'@'127.0.0.1';
FLUSH PRIVILEGES;
EXIT;
```

Prepare and verify the application:

```powershell
npm run db:migrate
npm run db:seed
npm run db:check
npm run verify
```

Start it in the foreground:

```powershell
npm run dev
```

Keep that PowerShell window open and visit the UI address printed by Vite.

## 12. Database selection

MySQL is the default:

```env
DATABASE_TYPE=mysql
MYSQL_DATABASE_URL=mysql://lbs_app:lbs_local_dev@127.0.0.1:3306/lbs_app
```

The application also supports PostgreSQL. To use it, change only this value before running setup:

```env
DATABASE_TYPE=postgresql
```

PostgreSQL is optional. Students following the project presentation should normally keep MySQL.

## 13. Common Windows problems

### PowerShell says scripts are disabled

Confirm that the command is being entered in PowerShell. The prompt should begin with `PS`. If `Set-ExecutionPolicy` is reported as an unknown command, enter this in Command Prompt first:

```cmd
powershell
```

Then use:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
Get-ExecutionPolicy -Scope Process
```

The second command should print `Bypass`. Then rerun the setup or start script.

If setting the process policy still fails, run the required script directly:

```powershell
# First-time setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\infra\software\provision\local\windows\setup.ps1"

# Daily start
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\infra\software\runtime\local\windows\start.ps1"

# Daily stop
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\infra\software\runtime\local\windows\stop.ps1"
```

To inspect all execution-policy levels:

```powershell
Get-ExecutionPolicy -List
```

If `MachinePolicy` or `UserPolicy` was enforced by a school or company administrator, Windows may reject both methods. Do not weaken the computer's permanent security policy. Ask the administrator to allow the trusted project scripts or follow the manual npm/MySQL setup in section 11.

### `node` or `npm` is not recognized

Install Node.js 22+ or allow `setup.ps1` to install it. Close and reopen PowerShell afterward.

Check:

```powershell
node --version
npm --version
```

### `mysql` is not recognized

Add the MySQL `bin` directory to `PATH`. A common location is:

```text
C:\Program Files\MySQL\MySQL Server 8.4\bin
```

Reopen PowerShell and check:

```powershell
mysql --version
```

### MySQL root access is denied

Confirm the root password and that MySQL accepts TCP connections on `127.0.0.1:3306`:

```powershell
mysql --protocol=tcp -h 127.0.0.1 -u root -p
```

### MySQL is installed but stopped

Open:

```text
services.msc
```

Find the service whose name begins with `MySQL`, start it, and rerun setup.

### A port is already occupied

Stop the conflicting application. If setup previously created `.env` with unavailable ports, remove only `.env` and rerun:

```powershell
Remove-Item .env
.\infra\software\provision\local\windows\setup.ps1
```

The script will choose another complete localhost port set.

### The UI reports that the local service is unavailable

Run:

```powershell
npm run db:check
npm run verify
```

If `start.ps1` failed, inspect:

```powershell
Get-Content .lbs-runtime-error.log
Get-Content .lbs-runtime.log
```

### The frontend cannot resolve an application-shell file

Confirm this file exists:

```text
frontend\src\app\application-shell\application-shell.js
```

The correct import in `frontend\src\main.js` is:

```js
./app/application-shell/application-shell.js
```

If the file is missing, the project copy is incomplete. Copy the complete shared folder again instead of reconstructing it from individual files.

## 14. Project structure

```text
algo/                  six independent load-balancing algorithms
backend/               REST API, Socket.IO, services, and database access
frontend/              Vite browser UI, components, pages, and charts
infra/db/              MySQL and PostgreSQL migrations and seeds
infra/software/        Windows setup and runtime scripts
scripts/               verification and benchmark commands
simulator/             traffic, scenarios, virtual engine, gateway, and workers
tests/                 unit, integration, scenario, and browser tests
```

## 15. Important project limits

- The normal runtime is local-only and binds to `127.0.0.1`.
- Deterministic mode is used for fair algorithm comparisons.
- HTTP mode is used to demonstrate real local processes, health checks, and failover.
- Simulated CPU and memory values are teaching estimates.
- Local HTTP response timing depends on the student's computer.
- The JavaScript gateway is an educational load balancer, not a production replacement for Nginx, HAProxy, or a cloud load balancer.
- Percentage improvements must be reported against a named algorithm, scenario, seed, configuration, and machine.
