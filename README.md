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
