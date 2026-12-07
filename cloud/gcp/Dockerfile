FROM node:22-alpine
WORKDIR /srv/cloud/gcp
COPY cloud/gcp/package.json cloud/gcp/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node cloud/gcp/*.mjs cloud/gcp/player.js cloud/gcp/frame-storage.js ./
COPY --chown=node:node web/community-password.mjs /srv/web/community-password.mjs
COPY --chown=node:node server/plugin-bundle.mjs server/gameplay-modules.mjs server/util.mjs /srv/server/
COPY --chown=node:node web/community-plugin-upload.mjs web/ui-locale.mjs web/ui-text.mjs web/community-en.json web/community-ja.json ./public/
COPY --chown=node:node web/community.html web/community.css web/community.mjs web/community-account.mjs web/community-upload.mjs web/community-password.mjs web/favicon.svg web/brand-icon.png ./public/
USER node
CMD ["node","server.mjs"]
