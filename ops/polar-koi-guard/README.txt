polar-koi-guard — синхронизация D:\polar-koi-370 с GitHub + проверка входящих изменений
==========================================================================================

Файлы:
  D:\polar-koi-370\        — рабочая копия репозитория (ветка main)
  D:\polar-koi-guard\      — этот инструмент (лежит ВНЕ репозитория, друг его не изменит)
    sync.bat               — запустить синхронизацию (окно консоли)
    check.bat              — только проверить входящие изменения, ничего не подтягивать
    accept.bat             — подтвердить входящие после ручной проверки
    guard_sync.py          — логика синхронизации и гейта
    audit_git.py           — статический сканер входящих коммитов
    selftest.py            — самопроверка (python selftest.py)
    reports\               — отчёты аудита (last-audit.txt — последний)
    state\state.json       — состояние (какой коммит проверен/заблокирован)
    BLOCKED.txt            — появляется, когда входящие изменения заблокированы
    guard.log              — лог синхронизации

КАК ПОЛЬЗОВАТЬСЯ
  1. Двойной клик по sync.bat. Откроется окно консоли, раз в 10 секунд:
       - коммитит и отправляет локальные изменения в origin/main;
       - забирает новые коммиты друга, но сначала проверяет их;
       - подтягивает проверенные коммиты (git rebase origin/main);
       - отправляет локальные коммиты (обычный push, без force).
  2. Остановка — просто закрой окно консоли (или Ctrl+C).
     Автозапуска нет: после перезагрузки синк сам не стартует, пока не откроешь sync.bat.
  3. Не запускай два окна sync.bat одновременно на одну папку.

ЧТО ДЕЛАЕТ ПРОВЕРКА (audit_git.py)
  Каждый новый коммит из origin/main, которого ещё нет локально, сканируется ДО подтягивания.
  Ничего не запускается и не распаковывается — читаются только git-объекты.

  BLOCK (высокий риск) — pull НЕ выполняется, изменения не попадают в папку:
    - файлы .exe .dll .scr .msi .bat .cmd .ps1 .vbs .vbe .jse .wsf .wsh .lnk .jar .class .reg .hta ...
    - исполняемые/архивные сигнатуры (MZ, ELF, PK) под чужим расширением;
    - закодированный PowerShell, FromBase64String, iex, download+exec (curl|sh, iwr|iex);
    - обфускация eval/exec/base64/marshal;
    - вебхуки Discord/Telegram/Slack, pastebin, interact.sh (слив данных);
    - обращения к паролям браузеров, Chrome Login Data, Firefox Profiles, .ssh/id_*, wallet.dat,
      Discord Local Storage, CryptUnprotectData;
    - автозагрузка (Run/RunOnce, schtasks /create, shell:startup, systemd, LaunchAgents);
    - отключение защиты (vssadmin delete, Set-MpPreference, Set-ExecutionPolicy Bypass и т.п.);
    - изменения AGENTS.md / CLAUDE.md / opencode.json / .opencode/ / .claude/ (агент читает их сам!);
    - изменение .gitattributes с filter=, подмена/невидимые символы в имени файла, двойные расширения.
  REVIEW (средний риск) — pull выполняется, но в лог и отчёт пишется предупреждение:
    - новые .sh .zip .pyw .rb .php .lua и т.п.;
    - os.system, subprocess(shell=True), eval/exec, длинные base64/hex-блоки;
    - curl/wget/Invoke-WebRequest, certutil/bitsadmin/mshta/rundll32, cmd /c, reg add;
    - сырые IP-ссылки, сокращатели ссылок, майнеры (stratum, xmrig);
    - CI-workflow (.github/*.yml), .npmrc, .vscode/tasks.json, .husky/;
    - запись в git config --global / .git/hooks.
  CLEAN — замечаний нет.

  Если пришёл BLOCK:
    - синк пишет в лог, что именно нашёл, и создаёт BLOCKED.txt + отчёт в reports\;
    - изменения НЕ подтянуты; локальные коммиты стоят в очереди;
    - посмотри отчёт (reports\last-audit.txt), попроси III проверить diff;
    - если всё чисто — запусти accept.bat (подтверждает текущий входящий коммит), синк
      подтянет его на следующем такте;
    - если это реально вредоносное — не подтверждай, удали файлы из GitHub/попроси друга убрать.

  Проверка — это фильтр по сигнатурам, а не антивирус. 100% гарантии нет, поэтому
  сомнительные изменения (BLOCK/REVIEW) лучше показать III перед подтверждением.

БЕЗОПАСНОСТЬ
  - Скрипт выполняет только git-команды; файлы из репозитория не запускаются.
  - Хуки .git/hooks отключены для всех git-вызовов скрипта (core.hooksPath на пустую папку).
  - Force-push не используется. Синхронизируется только ветка main.
  - Локальные секреты/мусор дополнительно исключены в .git/info/exclude (его нельзя
    изменить коммитом из GitHub): .env, *.key, secrets/, config/, horizon/saves/,
    horizon/options.txt, via-alts.txt, node_modules/, target/, *.log и т.д.
  - Конфликт rebase не разрешается автоматически: rebase отменяется, синк ждёт ручного
    разрешения (git pull --rebase -> поправить -> git add -> git rebase --continue -> push).

ПРОВЕРКА ВРУЧНУЮ
  cd D:\polar-koi-370
  git fetch origin
  git status --short --branch
  git diff --stat HEAD origin/main
  Должно быть: ## main...origin/main, без ahead/behind и без diff.
