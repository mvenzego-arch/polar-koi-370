# polar-koi-370

Приватный рабочий репозиторий проекта. Владелец: `mvenzego-arch`. Второй участник с правом записи: `chillyachiken-glitch`.

Правила для агентов лежат в [AGENTS.md](AGENTS.md) и подхватываются OpenCode автоматически.

## Вход для второго участника (Windows)

```powershell
winget install Git.Git
winget install GitHub.cli
gh auth login
git clone https://github.com/mvenzego-arch/polar-koi-370.git
cd polar-koi-370
opencode
opencode auth login
```

`gh auth login` — под своим GitHub-аккаунтом, у которого есть доступ к репозиторию. `opencode auth login` — свой API-ключ провайдера модели.

## Проверка

```powershell
python -m unittest discover -s tests -v
```

## Minecraft 26.3 на Via (Horizon)

`horizon/` — официальная Windows-сборка Via dlc на базе Horizon v0.2.97: Minecraft Java Edition 26.3, нативный клиент (лицензия MIT, https://github.com/horizon-rust/horizon/releases/tag/v0.2.97). Внутри лежат `horizon-client.exe`, `horizon-server.exe`, `horizon-prepare.exe`, `horizon-ctl.exe`, `PLAY.txt`, `LICENSE`, `research-lock.json`, `exporters/`, `mods/`, `tools/` и `crates/` из релиза. SHA-256 релизного архива `horizon-windows-x64.zip`: `29d3cef224aecdafea314cf6a3acb5caf8228edef9a3c5d73a0b4fe3b2696fca`.

Что изменено в `horizon-client.exe` и `horizon-ctl.exe`:

- Иконка Horizon удалена из ресурсов и окна: Проводник и панель задач показывают стандартную нейтральную иконку; в свойствах файла `ProductName`/`FileDescription`/`InternalName` — `Via Dlc`.
- Заголовок окна — `Via Dlc`, шапка `--help` — `Via Dlc — Minecraft Java Edition 26.3`; отчёты о сбоях, лог, Discord Rich Presence и User-Agent подписаны `Via Dlc`.
- На Windows рендерер по умолчанию запускается на DirectX 12 (Vulkan и OpenGL — запасные): Vulkan-драйвер AMD при полноэкранном окне переключал монитор со 144 на 59 Гц.
- На титульном экране баннер `RUST EDITION` заменён на `VIA EDITION` (`horizon/resources/26.3/assets/minecraft/textures/gui/title/edition.png`).
- В главном меню убрана кнопка `Minecraft Realms`.
- В «Настройках» доступны `Online...` и `Skin Customization...`; `Mods...` и `Credits & Attribution...` убраны из главного списка, кнопка `Mods...` убрана со страницы Via Settings; `Music & Sounds...` открывается; слот `Accessibility Settings...` переименован в `Resource Packs` и открывает выбор наборов ресурсов (ключ `via.resource_packs` добавлен в `en_us.json` и `ru_ru.json`).
- Главный экран заменён нативным меню ViA DLC и рисуется самим `horizon-client.exe` (без Electron): фон на восстановленном wgpu-шейдере, вордмарк `ViA DLC` шрифтом Playfair Display Italic, шрифты Inter и Montserrat, пять кнопок (`Singleplayer`, `Multiplayer`, `Alt Manager`, `Options`, `Quit`) со стеклянным эффектом, капсула «ФОН» с тремя пресетами. В `Alt Manager` и «Настройках» вордмарк скрывается. Кнопки и переключатель фона работают в собственных логических координатах окна с учётом DPI.
- Фон меню и стеклянные панели рисуются в два прохода wgpu: шейдер фона компилируется FXC на DirectX 12 за доли секунды, поэтому запуск на DX12 идёт без задержки (~17 с раньше).
- `Alt Manager` хранит список ников в `via-alts.txt`, выбранный ник записывается в `horizon-player.txt` (`name:...`). Выбранный фон (1–3) хранится в `via-menu.txt` рядом с `options.txt`. Оба файла локальные и в репозиторий не попадают.
- Кнопка `Options` открывает страницу «Настройки» в том же стиле: дальность прорисовки, угол обзора, максимальный FPS, вертикальная синхронизация, полноэкранный режим, громкость, субтитры и яркость. `Esc` или стрелка назад возвращают на главный экран, кнопка «Все настройки...» открывает полный экран настроек Horizon; изменения применяются сразу и пишутся в `options.txt`.

`horizon/resources/26.3/` — ресурсы, подготовленные `horizon-prepare` из собственной копии Minecraft Java Edition 26.3 (клиентский JAR, серверный JAR, библиотеки, assets). Ванильного Java-клиента, `server.jar`, `libraries/` и исходников в репозитории нет. Звуки подготовлены (`assets/minecraft/sounds`, `sounds.json`) и лежат в ресурсах.

Запуск:

```bat
start_horizon.bat
start_horizon.bat --width 1600 --height 900 --name Player
```

Батник запускает `horizon-client.exe` с ресурсами из `horizon\resources\26.3`; рабочий каталог — `horizon\` (миры в `horizon\saves\`, настройки в `horizon\options.txt`). Если ресурсов нет, батник вызывает `horizon-prepare.exe --prepare --root horizon`: нужны установленная и хотя бы раз запущенная Minecraft 26.3 из официального лаунчера, Java 25 и серверный JAR (`HORIZON_SERVER_JAR`, `HORIZON_MINECRAFT_DIR`, подробности в `horizon/PLAY.txt`). Полная подготовка заново: из каталога `horizon\` выполнить `horizon-prepare.exe --prepare --server-jar PATH\server.jar --minecraft-dir PATH`, при необходимости звуки — `horizon-prepare.exe sounds --minecraft-dir PATH`.

## ClickGUI (Via ClickGUI)

ClickGUI встроен в `horizon-client.exe` через WebView2 и открывается внутри окна игры. Отдельный Electron-оверлей и `npm install` больше не нужны; `start_horizon.bat` запускает только игру.

- `Right Shift` — открыть/закрыть ClickGUI; `Esc` или `Right Shift` на самой странице — закрыть и вернуться в игру без паузы. При потере фокуса игры страница скрывается, управление возвращается игре.
- Загружается настоящая страница `via-clickgui/web/clickgui.html` (CSS, JS, анимации, звук и все 100 модулей) через виртуальный хост WebView2 `https://via.clickgui/`. В режиме встроенного хоста страница получает класс `webview-host`, а WebView2 держит непрозрачный фон `#04060a`, чтобы не зависеть от прозрачной композиции поверх Vulkan/DX12-свапчейна. Вместо прозрачности клиент отдаёт на страницу живой кадр без HUD: на GPU через wgpu кадр размывается разделимым гауссовым фильтром (до 2,5σ, линейно спаренные выборки): на резком участке перехода — в полном разрешении окна, при сильном размытии (от 2px) — в половинном разрешении с линейным префильтром, после чего готовый RGBA-кадр передаётся через общую память WebView2 (`sharedbufferreceived`, без PNG и base64) и рисуется в `#via-bg` под ClickGUI как WebGL2-текстура (`texImage2D`/`texSubImage2D` и полноэкранный блит; на 2D-контексте остаётся запасной `putImageData`) без CSS-фильтра и покадровой очереди на странице. Радиус размытия считается на стороне клиента по часам хоста и обновляется каждый отрендеренный кадр: при открытии 0 → 8px за 320 мс, при закрытии 8 → 0px за 160 мс, поэтому переход плавный и равномерный по всему окну. Пока ClickGUI открыт, скрытая игра рендерится в темпе дисплея (60–240 Гц), поэтому фон приходит на каждой частоте обновления монитора (60–240 Гц) и не упирается в 30 Гц; чтение кадра с GPU идёт асинхронно и не тормозит игру, а при недоступности общей памяти остаётся запасной путь с PNG data URL. Открытие и закрытие идут с теми же CSS-анимациями (каскад колонок, затухание, звук). Перед показом WebView2 кадр прогревается скрытно: страница получает живой кадр, рисует его в `#via-bg` и отвечает `backgroundReady`; контроллер остаётся тёплым с запуска — дочернее окно WebView2 держится на экране в слое с альфа-каналом 1 и флагом `WS_EX_TRANSPARENT`, то есть невидимо и без перехвата ввода, поэтому показ не платит за активацию поверхности. После `ready` хост отправляет `stage`: страница один раз прогревает открытую раскладку, пока контроллер припаркован за альфа-слоем 1, с отключёнными переходами и паузой CSS-анимаций, вооружает каскад колонок и затухание фона через WAAPI в стартовых кадрах и отвечает `staged`. Затем хост получает следующий живой кадр с флагом `fresh:true`, загружает его и подтверждает `freshPainted`; только после этого контроллер становится видимым, получает фокус и `setOpen`, который запускает уже вооружённые WAAPI-анимации без пересчёта стилей и растеризации открытого дерева на виду. Это убирает устаревший кадр, скачок фона и застывание при появлении интерфейса. При закрытии последний кадр и `gui-open` остаются под анимацией до самого скрытия WebView2; затем раскладка возвращается к стартовым значениям каскада, CSS-анимации ставятся на паузу, а `requestAnimationFrame`-циклы страницы останавливаются (`via-idle`), и окно WebView2 снова паркуется прозрачным и пропускающим ввод в игру. Поэтому при открытии, повторном открытии и закрытии нет тёмной вспышки `#04060a`. Звук прогревается заранее (`warmUiAudio`), а `setOpen` применяет открытие сразу, без ожидания дополнительных кадров рендерера.
- В настройках модуля ClickGUI (ПКМ по строке `ClickGUI`, раздел `Background`) доступны фоны колонок `Off`, `Caustics`, `Deep Space`, `Aurora Waves` — те же шейдеры, что в главном меню Via Dlc, — а также `Aurora`, `Waves`, `Grid`, `Dust` и `Custom`. Шейдерные фоны рисуются через WebGL2 внутри каждой колонки и сохраняются в состоянии страницы.
- Состояние модулей страница отправляет в нативный клиент (`state`) при запуске и каждом сохранении; нативный клиент зеркалирует его в `Via` и сохраняет в `via-clickgui.json`, настройки самой страницы остаются в `localStorage` (`via.clickgui.state.v1`).
- Если WebView2 Runtime или страница недоступны, автоматически включается прежний нативный рендерер Via (`via.rs`).
- Игровые хуки читают включённые модули с каждого тика: `FullBright`, `Sprint`, `NoSlow`, `ViewModel`, `Notifications`, `KillAura` (Range, CPS, режим, только игроки), `AutoTotem`, `AutoArmor`, `AutoEat`, `FastPlace`, `AutoRespawn`. Хуки инвентаря (`AutoTotem`, `AutoArmor`, `AutoEat`) работают только там, где клиент владеет инвентарём (одиночная игра и LAN-хост); в удалённой игре остаются боевые хуки и `AutoRespawn`.
- Пользовательский HUD вырезан: HTML-слой, нативный рендер и передача HUD-слоя в ClickGUI удалены, остаётся штатный HUD игры. Данные для автоматизации идут от `horizon-client.exe --control`: клиент пишет TCP-порт и токен в `%TEMP%\horizon-control.json`; `start_horizon.bat` уже передаёт `--control`.
- Переменные окружения: `VIA_CLICKGUI_ROOT` — корень репозитория с `via-clickgui/web/clickgui.html`, `VIA_WEBVIEW_DATA` — каталог профиля WebView2 (по умолчанию `%LOCALAPPDATA%\Via\ClickGUI\WebView2`), `VIA_WEB_LOG` — файл лога моста, `VIA_WEB_DEBUG` — подробный лог.
- `start_clickgui.bat` оставлен для совместимости: запускает `start_horizon.bat`, а без явных `--width`/`--height` подставляет окно `1920x1080`, чтобы раскладка ClickGUI совпадала с эталонным размером; переданные аргументы имеют приоритет.

## Ежедневный цикл

```powershell
git pull --rebase
# работа
git add -A
git commit -m "что сделано"
git push
```

## Синхронизация в реальном времени

Правила в `AGENTS.md` требуют от агента коммит и push после каждой задачи. Чтобы правки уходили на GitHub, не дожидаясь конца задачи, оба участника запускают фоновый синхронизатор. Раз в 10 секунд он коммитит и отправляет изменения, забирает чужие коммиты через `git pull --rebase` и пушит локальные:

```powershell
python ops/git-sync/git_sync.py
```

Запуск без окна консоли, флаги и разрешение конфликтов — в [ops/git-sync/README.md](ops/git-sync/README.md). Синхронизируется текущая ветка: чтобы видеть правки друг друга, оба работают в одной ветке (обычно `main`). Авто-коммит делает `git add -A`, поэтому локальные артефакты должны быть в `.gitignore`.

## Что не коммитится

`.env`, ключи (`*.key`, `*.pem`), `secrets/`, `config/`, `node_modules/`, виртуальные окружения, логи и артефакты сборки. Полный список — в `.gitignore`.
