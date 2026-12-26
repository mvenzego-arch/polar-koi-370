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

Экран входа построен на HTML-бренд-блоке `ViA DLC`: посимвольное появление, световой блик, дышащее свечение и обратное растворение перед показом меню. Legacy SVG-логотип и его JS-анимация удалены; экспорт `VIA.brand` отдаёт текущую фазу и элемент блока.

Наведение и фокус на пунктах меню подсвечивают строку точечным радиальным светом и двигают вертикальный рельс слева от списка (`VIA.menu`); при открытии модалки подсветка сбрасывается.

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
