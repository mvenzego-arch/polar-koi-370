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

Наведение и фокус на пунктах меню подсвечивают строку точечным радиальным светом и двигают вертикальный рельс слева от списка (`VIA.menu`); при открытии модалки подсветка сбрасывается.

Внизу по центру — док активного аккаунта (`VIA.dock`) с быстрым переключением (`VIA.popover`): список сохранённых аккаунтов, отметка активного, переход в Alt Manager. Док закрывается по Esc, клику вне и при открытии модалки; на узких экранах поднимается над строкой статуса и кнопкой языков.

Проверка:

```powershell
python -m unittest discover -s tests -v
```

## Ежедневный цикл

```powershell
git pull --rebase
# работа
git add -A
git commit -m "что сделано"
git push
```

## Что не коммитится

`.env`, ключи (`*.key`, `*.pem`), `secrets/`, `config/`, `node_modules/`, виртуальные окружения, логи и артефакты сборки. Полный список — в `.gitignore`.
