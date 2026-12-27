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

## Главное меню

`mainmenu.html` — автономный прототип главного меню ViA DLC: океан на WebGL с Canvas2D-фолбэком, 3D-параллакс пыли, сценарии первого и повторного запуска, модалки Singleplayer / Multiplayer / Alt Manager / Options / Languages / Quit, сохранение настроек в localStorage и EN/RU-локализация.

Экран входа построен на HTML-бренд-блоке `ViA DLC`: живой текст с косой маской-развёрткой (105°, мягкий край 15%) и светящейся точкой-пером на кромке, затем растворение через opacity, blur и scale. Legacy SVG-логотип и его JS-анимация удалены; экспорт `VIA.brand` отдаёт фазу, прогресс и элемент блока. Если веб-шрифты не успели за 1200 мс, сессия остаётся на локальных fallback-стеках (`data-fonts="fallback"`).

Пункты меню — стеклянные кнопки (`backdrop-filter`, градиентная рамка, спекулярное пятно под курсором) с каскадным появлением, мягкой подсветкой-фоном позади списка и магнитным притяжением к курсору (`VIA.menu`). Магнитное смещение ограничено ±4 px по X и ±2 px по Y, масштаб наведения 1.025, нажатия 0.96; `Quit` подсвечивается красным. При `prefers-reduced-motion` остаётся только быстрый fade, без магнитного сдвига и свечения. При открытии модалки физика и подсветка сбрасываются.

Внизу по центру — док активного аккаунта (`VIA.dock`) с быстрым переключением (`VIA.popover`): список сохранённых аккаунтов, отметка активного, переход в Alt Manager. Док закрывается по Esc, клику вне и при открытии модалки; на узких экранах поднимается над строкой статуса и кнопкой языков.

Проверка:

```powershell
python -m unittest discover -s tests -v
```

## Minecraft 26.3 на Via (Horizon)

`horizon/` — официальная Windows-сборка Via dlc на базе Horizon v0.2.97: Minecraft Java Edition 26.3, нативный клиент (лицензия MIT, https://github.com/horizon-rust/horizon/releases/tag/v0.2.97). Внутри лежат `horizon-client.exe`, `horizon-server.exe`, `horizon-prepare.exe`, `horizon-ctl.exe`, `PLAY.txt`, `LICENSE`, `research-lock.json`, `exporters/`, `mods/`, `tools/` и `crates/` из релиза. SHA-256 релизного архива `horizon-windows-x64.zip`: `29d3cef224aecdafea314cf6a3acb5caf8228edef9a3c5d73a0b4fe3b2696fca`.

Что изменено в `horizon-client.exe` и `horizon-ctl.exe`:

- Встроенная иконка Horizon заменена на стандартную иконку Minecraft (травяной блок) — в ресурсах PE и в окне/панели задач; в свойствах файла `ProductName`/`FileDescription` — `Via dlc`.
- Заголовок окна — `ViA DLC 26.3`, версия в футере титульного экрана — `Via dlc 26.3`, шапка `--help` — `Via dlc — Minecraft Java Edition 26.3`.
- На титульном экране баннер `RUST EDITION` заменён на `VIA EDITION` (`horizon/resources/26.3/assets/minecraft/textures/gui/title/edition.png`).
- В главном меню убрана кнопка `Minecraft Realms`.
- В «Настройках» убраны `Online...`, `Skin Customization...`, `Horizon Settings...`, `Mods...`, `Credits & Attribution...`; `Music & Sounds...` открывается; слот `Accessibility Settings...` переименован в `Resourse packs` и открывает выбор наборов ресурсов (ключ `via.resource_packs` добавлен в `en_us.json` и `ru_ru.json`).
- Главный экран заменён нативным меню ViA DLC: фон на wgpu-шейдере, появление логотипа с пером, пять кнопок (`Singleplayer`, `Multiplayer`, `Alt Manager`, `Options`, `Quit`) с магнитным наведением, переключатель фона «ФОН» на три варианта и своя шапка окна `ViA DLC 26.3` высотой 36 px. Появление пропускается кликом, `Space` или `Esc`, в полноэкранном режиме шапки нет.
- `Alt Manager` хранит список ников в `via-alts.txt`, выбранный ник записывается в `horizon-player.txt` (`name:...`). Выбранный фон (1–3) хранится в `via-menu.txt` рядом с `options.txt`. Оба файла локальные и в репозиторий не попадают.

`horizon/resources/26.3/` — ресурсы, подготовленные `horizon-prepare` из собственной копии Minecraft Java Edition 26.3 (клиентский JAR, серверный JAR, библиотеки, assets). Ванильного Java-клиента, `server.jar`, `libraries/` и исходников в репозитории нет. Звуки подготовлены (`assets/minecraft/sounds`, `sounds.json`) и лежат в ресурсах.

Запуск:

```bat
start_horizon.bat
start_horizon.bat --width 1600 --height 900 --name Player
```

Батник запускает `horizon-client.exe` с ресурсами из `horizon\resources\26.3`; рабочий каталог — `horizon\` (миры в `horizon\saves\`, настройки в `horizon\options.txt`). Если ресурсов нет, батник вызывает `horizon-prepare.exe --prepare --root horizon`: нужны установленная и хотя бы раз запущенная Minecraft 26.3 из официального лаунчера, Java 25 и серверный JAR (`HORIZON_SERVER_JAR`, `HORIZON_MINECRAFT_DIR`, подробности в `horizon/PLAY.txt`). Полная подготовка заново: из каталога `horizon\` выполнить `horizon-prepare.exe --prepare --server-jar PATH\server.jar --minecraft-dir PATH`, при необходимости звуки — `horizon-prepare.exe sounds --minecraft-dir PATH`.

## ClickGUI (Via ClickGUI)

`start_horizon.bat` сам вызывает `start_clickgui.bat` и поднимает оверлей поверх окна игры. Если Electron ещё не установлен, `start_clickgui.bat` выполнит `npm install` в `via-clickgui\app` (нужен Node.js). Ручной запуск: `start_clickgui.bat`.

- `Right Shift` — открыть/закрыть ClickGUI; `Esc` — закрыть и вернуться в игру без паузы.
- Фон — живой кадр окна Minecraft, размытый и затемнённый; клики, перетаскивание и прокрутка работают внутри оверлея.
- Настройки модулей и слайдеров сохраняются в `localStorage` страницы (`via.clickgui.state.v1`).
- Звуки интерфейса синтезируются через WebAudio; звуки игры лежат в `horizon/resources/26.3/assets/minecraft/sounds`.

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

клиент хуйня
