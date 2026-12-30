# Развёртывание в K3s

1. Скачайте `dist` из зелёной проверки `main`. Вне репозитория подготовьте публичный `defaults.json` по [примеру](../../README.md#начальные-настройки): каждый заданный адрес — HTTPS, без ключей.
2. Укажите `CLOUDOS_HOST`, `SERVER_NODE`, `KEDA_NAMESPACE` и `NGINX_ALPINE_DIGEST` в окружении. Нужны Traefik (`fleet-web`, `websecure`) с сертификатом для имени и KEDA HTTP Add-on в `KEDA_NAMESPACE`. Сгенерируйте манифест локально, без доступа к кластеру:

   ```sh
   DIST_DIR=/path/to/dist DEFAULTS_FILE=/path/to/defaults.json OUTPUT_DIR=/path/to/release \
     deploy/k3s/build-configmap.sh
   ```

3. При согласованном выпуске оператор применяет `kubectl apply --server-side -f /path/to/release/apply.yaml` и проверяет стол, `/terminal.html` и `/defaults.json` через HTTPS. Хеши архива, настроек и nginx запускают обновление пода при изменении файлов. Сгенерированный манифест не коммитьте.
4. Для отката примените предыдущий `apply.yaml` той же командой. Для удаления сначала удалите Ingress `cloudos` в `KEDA_NAMESPACE`, потом пространство `cloudos`; KEDA не удаляйте.
