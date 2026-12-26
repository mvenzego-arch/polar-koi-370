# Minecraft Java Edition 26.3 — vanilla files and sources

Официальные файлы Minecraft Java Edition 26.3 (релиз 15.09.2026) и декомпилированные исходники.

## Файлы

| Путь | Что это | Размер | SHA-1 |
|---|---|---|---|
| `server.jar` | официальный ванильный сервер Mojang | 62 294 556 байт | `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` |
| `client.jar` | официальный клиент Mojang (он же `26.3.jar`) | 41 483 720 байт | `e877b6a07acd633fb3bb475002175cec036e7b87` |

Источники:

- сервер: https://piston-data.mojang.com/v1/objects/33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c/server.jar
- клиент: https://piston-data.mojang.com/v1/objects/e877b6a07acd633fb3bb475002175cec036e7b87/client.jar
- манифест версии: https://piston-meta.mojang.com/v1/packages/8a56e718e635b6285e362744be29149f3402cc6c/26.3.json

## Исходники

- `sources/client/` — 7 301 `.java`: все классы `client.jar`.
- `sources/server/` — 5 037 `.java`: классы `server-26.3.jar` из `server.jar`.

Декомпиляция: Vineflower 1.11.1, `java -jar vineflower-1.11.1.jar <jar> <папка>`, Java 25. В `sources/` только `.java`, ресурсы остались в jar.

## Запуск

- Сервер: `java -Xmx2G -jar server.jar nogui`. Первый запуск создаёт `eula.txt`, `server.properties` и `world`; для старта нужно поставить `eula=true` в `eula.txt` (согласие с Minecraft EULA).
- Клиент: запускается через лаунчер с библиотеками и ассетами версии 26.3; `client.jar` — ванильный jar версии.
