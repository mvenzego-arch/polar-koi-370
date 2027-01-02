polar-koi-guard — синхронизация D:\polar-koi-370 с GitHub + проверка входящих изменений
==========================================================================================

Состав
  D:\polar-koi-370\        — рабочая копия репозитория (ветка main)
  D:\polar-koi-guard\      — этот инструмент (лежит ВНЕ репозитория, друг его не изменит)
    sync.bat               — запуск синхронизации двойным кликом (окно консоли)
    check.bat              — только проверить входящие из origin/main (без pull, рабочая копия не меняется)
    accept.bat             — подтвердить проверенный входящий коммит (BLOCK), чтобы синк его подтянул
    guard_sync.py          — синхронизация и гейт
    audit_git.py           — статический сканер входящих изменений
    selftest.py            — автономные тесты на временных git-репозиториях (без сети и GitHub)
    repo.txt               — путь к рабочей копии репозитория (одна строка)
    .gitignore             — чтобы runtime-файлы не попали в коммит при запуске копии из репозитория
    reports\               — отчёты аудита; reports\last-audit.txt — последний
    state\state.json       — состояние (какой коммит проверен/подтверждён)
    BLOCKED.txt            — создаётся при BLOCK: причина, SHA, замечания
    guard.log              — лог синхронизации
    empty-hooks\           — пустая папка, подменяет .git/hooks для вызовов git из скрипта

Путь к репозиторию берётся так: параметр --repo → переменная POLAR_KOI_REPO → repo.txt
рядом со скриптом → D:\polar-koi-370. Скрипты работают при запуске из любого каталога;
bat-файлы сами переходят в свою папку.

КАК ПОЛЬЗОВАТЬСЯ
  1. Двойной клик по sync.bat. Открывается окно консоли, раз в 10 секунд:
       1) проверяет, что ветка только main (на другой ветке пишет причину и не работает);
       2) коммитит локальные изменения (git add -A, commit; .gitignore и .git/info/exclude соблюдаются);
       3) git fetch origin;
       4) новые коммиты origin/main проверяются ДО подтягивания (диапазон от merge-base
          с локальным HEAD до origin/main — свои локальные коммиты повторно не проверяются);
       5) BLOCK — pull/rebase не выполняются, рабочая копия не меняется, пишутся
          reports\last-audit.txt и BLOCKED.txt (причина + SHA);
          REVIEW — предупреждение в лог и отчёт, затем подтягивание;
          CLEAN — тихо подтягивает и сохраняет отчёт;
       6) подтягивание только через git rebase origin/main;
       7) после успешного rebase — обычный git push в origin/main (без force).
  2. Остановка — просто закрой окно консоли (или Ctrl+C).
     Автозапуска нет: после перезагрузки синк сам не стартует, пока не откроешь sync.bat.
  3. Не запускай два окна sync.bat одновременно на одну папку.

BLOCK / REVIEW / CLEAN
  BLOCK (высокий риск, pull НЕ выполняется):
    - расширения: .exe .dll .bat .cmd .ps1 .psm1 .vbs .vbe .jse .wsf .wsh .hta .jar .class
      .lnk .msi .scr .com .pif .cpl .reg .sys .drv .ocx .msp .psd1;
    - сигнатуры MZ / ELF / Mach-O / Java class / PK под чужим расширением или без расширения
      (включая файлы с расширением картинок/медиа);
    - закодированный PowerShell (-EncodedCommand и т.п.), FromBase64String, длинные base64-блоки (>=400 символов);
    - iex, Invoke-Expression, DownloadString, WebClient, Start-BitsTransfer, bitsadmin;
    - curl/wget ... | sh, curl ... && sh/./chmod+x, iwr/irm ... | iex, скачивание и немедленный запуск;
    - вебхуки Discord/Telegram/Slack, pastebin, interact.sh, webhook.site, oast.*, отправка файлов
      на внешние адреса (curl -F/-T/--upload-file, Invoke-RestMethod -InFile, requests.post(files=...));
    - чтение хранилищ паролей браузеров: Login Data, Cookies, Local State, Firefox Profiles,
      logins.json, key3/key4.db, CryptUnprotectData, .ssh/id_*, .aws/credentials, wallet.dat,
      Discord Local Storage/leveldb, cmdkey /list; приватные ключи (-----BEGIN ... PRIVATE KEY-----);
    - автозагрузка: CurrentVersion\Run/RunOnce, shell:startup, Startup-папки, schtasks /create,
      Register-ScheduledTask, New-ScheduledTask, systemd, LaunchAgents;
    - отключение защиты: Defender (Set-MpPreference, DisableRealtimeMonitoring, DisableAntiSpyware,
      sc stop WinDefend и т.п.), SmartScreen, firewall (netsh advfirewall ... state off,
      Set-NetFirewallProfile -Enabled False), Set-ExecutionPolicy Bypass/Unrestricted;
    - правки инструкций агентов: AGENTS.md, CLAUDE.md, opencode.json, system.md, .cursorrules,
      .opencode/**, .claude/**, .cursor/**, .codex/**, .gemini/**, .github/copilot*;
    - .gitattributes с filter=, .gitmodules, .husky/**, запись в .git/hooks, git config --global,
      core.hooksPath, core.sshCommand, git config alias.*;
    - любые изменения уже отслеживаемых файлов опасных расширений (например start_*.bat,
      horizon/*.exe, via-clickgui/app/*.ps1) — даже если это правка, а не новый файл;
    - невидимые/bidi-символы в пути, двойные расширения, подмодули (160000), >400 изменённых файлов;
    - github workflow с pull_request_target / workflow_run.
  REVIEW (средний риск, подтягивается с предупреждением в лог и отчёт):
    - новые .sh .zip .rar .7z .pyw .rb .pl .php .lua .pth и т.п.;
    - os.system/os.popen, subprocess(shell=True), eval/exec, шестнадцатеричные блобы;
    - iwr/irm/Invoke-WebRequest без немедленного запуска, powershell с ключами -c/-w/-ep/-nop и т.п.;
    - certutil/rundll32/regsvr32/mshta, cmd /c, cscript/wscript, reg add, скрытое окно;
    - сырые IP-URL, сокращатели ссылок, майнеры (stratum, xmrig);
    - CI-workflow .github/*.yml, .npmrc, .vscode/tasks.json, package.json с install-хуками;
    - запись в профиль shell (~/.bashrc и т.п.), файлы tokens.json/token.txt;
    - бинарное содержимое в текстовых файлах, слишком большие файлы (>2 МБ не сканируются),
      символические ссылки.
  CLEAN — замечаний нет; отчёт всё равно сохраняется в reports\.

ПОДТВЕРЖДЕНИЕ (accept.bat)
  accept.bat подтверждает ТОЛЬКО тот коммит и то состояние аудита, которое уже записано
  синком или check.bat (reports\last-audit.txt + state\state.json):
    - если origin/main уже изменился после проверки — подтверждение НЕ принимается,
      сначала нужен новый check.bat;
    - если отчёт отсутствует/устарел или локальная история изменилась — не принимается;
    - если блокировки нет (CLEAN/REVIEW) — подтверждать нечего.
  Постоянного режима «отключить проверку» нет. Force-push не используется.

  Если пришёл BLOCK:
    - посмотри BLOCKED.txt и reports\last-audit.txt (список коммитов, файлов, замечаний);
    - покажи отчёт / попроси III проверить diff;
    - если всё чисто — check.bat, затем accept.bat; синк подтянет коммит на следующем такте;
    - если это вредоносное — не подтверждай; убери файлы из GitHub / попроси друга убрать.

КОНФЛИКТ REBASE
  Автоматически не разрешается: rebase отменяется (git rebase --abort), ничего не пушится,
  в лог пишется «конфликт...», создаётся маркер .git/guard-sync-conflict. Повторные такты
  ждут, пока не изменится HEAD или origin/main. Ручное разрешение:
    cd D:\polar-koi-370
    git pull --rebase origin main
    (поправить конфликтные файлы)
    git add <файлы>
    git rebase --continue
    git push origin main
  После этого синк продолжит работу сам.

БЕЗОПАСНОСТЬ
  - Скрипт выполняет только git-команды; файлы из репозитория не запускаются и не распаковываются.
  - Хуки .git/hooks отключены для всех git-вызовов скрипта (core.hooksPath на пустую папку).
  - Локальные секреты/мусор дополнительно исключены в .git/info/exclude (его нельзя изменить
    коммитом из GitHub): .env, *.key, secrets/, config/, horizon/saves/, horizon/options.txt,
    via-alts.txt, node_modules/, target/, *.log и т.д.
  - Инструмент и его состояние лежат вне репозитория; коммит из GitHub не может изменить
    работающий у тебя скрипт.
  - Проверка — сигнатурный фильтр, а не антивирус: 100% гарантии нет. Файлы с вердиктом
    BLOCK не попадают в рабочую копию, пока ты (или III) не подтвердишь их вручную.

ПЕРЕНОС НА ВТОРОЙ КОМПЬЮТЕР
  1. Установить Git и Python 3.12 (python должен быть в PATH).
  2. Скопировать папку инструмента из репозитория (ops\polar-koi-guard) в D:\polar-koi-guard
     или клонировать репозиторий и скопировать туда же; в repo.txt вписать путь к своей
     рабочей копии (например D:\polar-koi-370), либо запускать с --repo "путь".
  3. Проверить: python D:\polar-koi-guard\selftest.py  (ожидается OK, тесты идут без сети).
  4. Открыть sync.bat. Автозапуск не настраивать.

ПРОВЕРКА ВРУЧНУЮ
  cd D:\polar-koi-370
  git fetch origin
  git status --short --branch
  git diff --stat HEAD origin/main
  Должно быть: ## main...origin/main, без ahead/behind и без diff.
