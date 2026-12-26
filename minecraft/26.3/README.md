# Minecraft Java Edition 26.3 — ванильные файлы, исходники и запуск

Официальные файлы Minecraft Java Edition 26.3 (релиз 15.09.2026), библиотеки, ассеты, декомпилированные исходники и запуск клиента.

## Файлы

| Путь | Что это | Размер | SHA-1 |
|---|---|---|---|
| `server.jar` | официальный ванильный сервер Mojang | 62 294 556 байт | `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` |
| `client.jar` | официальный клиент Mojang (он же `26.3.jar`) | 41 483 720 байт | `e877b6a07acd633fb3bb475002175cec036e7b87` |
| `26.3.json` | манифест версии от Mojang | 45 476 байт | — |
| `assets/indexes/34.json` | индекс ассетов версии | 597 235 байт | `56132402bccfa768f4c4d8f2a9db1f9df3fa8dfe` |
| `assets/objects/` | 5 149 объектов ассетов | 487 908 546 байт | по хешу в имени |
| `libraries/` | 114 jar-библиотек (все платформы) | 116 840 076 байт | по SHA-1 из `26.3.json` |
| `log_configs/client-1.21.2.xml` | конфиг log4j | 1 073 байта | `39384bd14c0606d812afec88d8aff595b2587dd9` |
| `classpath.txt` | 74 jar-библиотеки для Windows + `client.jar` | — | — |
| `classpath.jar` | pathing-jar для запуска клиента | — | — |
| `start_client.bat` | запуск клиента Minecraft 26.3 | — | — |

Источники:

- сервер: https://piston-data.mojang.com/v1/objects/33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c/server.jar
- клиент: https://piston-data.mojang.com/v1/objects/e877b6a07acd633fb3bb475002175cec036e7b87/client.jar
- манифест версии: https://piston-meta.mojang.com/v1/packages/8a56e718e635b6285e362744be29149f3402cc6c/26.3.json
- ассеты: https://resources.download.minecraft.net/

## Исходники

- `sources/client/` — 7 301 `.java`: все классы `client.jar`.
- `sources/server/` — 5 037 `.java`: классы `server-26.3.jar` из `server.jar`.

Декомпиляция: Vineflower 1.11.1, `java -jar vineflower-1.11.1.jar <jar> <папка>`, Java 25. В `sources/` только `.java`, ресурсы остались в jar.

## Запуск клиента

Нужна Java 25+ (`JAVA_HOME` или `java.exe` в `PATH`).

```bat
start_client.bat
start_client.bat Ник
```

Что делает батник:

- проверяет `client.jar`, `classpath.jar`, индекс ассетов и версию Java (нужна 25+);
- запускает `net.minecraft.client.main.Main` из `classpath.jar` (74 библиотеки Windows + `client.jar`);
- создаёт `game/` для мира, настроек, логов и нативов (`game/natives/{java,jna,lwjgl,netty}`);
- передаёт `--assetsDir assets --assetIndex 34`, рабочий каталог — `game/`;
- запускает клиент в офлайн-режиме: `--accessToken 0`, ник по умолчанию `Player` (или первый аргумент батника). Одиночная игра работает; для игры на онлайн-серверах с лицензией нужен официальный лаунчер.

Переменные окружения: `MC_USER` — ник, `MC_MEM` — Xmx (по умолчанию `2G`), `MC_GAME_DIR` — каталог игры (по умолчанию `game` рядом с батником).

Проверено локально: Java 25.0.4, `start_client.bat` открывает главное меню Minecraft 26.3, звук и текстуры загружаются, клиент подключается к серверу. Одиночный мир не проверялся. Каталог `game/` в git не попадает.

## Запуск сервера

```bat
java -Xmx2G -jar server.jar nogui
```

Первый запуск создаёт `eula.txt`, `server.properties` и `world`; для старта нужно поставить `eula=true` в `eula.txt` (согласие с Minecraft EULA).
