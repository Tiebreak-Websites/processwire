# syntax=docker/dockerfile:1
#
# Production images, one target per service of docker-compose.yml:
#
#   processwire  ProcessWire (PHP 8.4 + Apache): admin, APIs (/api/), MCP, OAuth
#   cms          CMS app (cms/), static build served by nginx; proxies /api/ to processwire
#   docs         Documentation (docs/), static build served by nginx
#
# Build one: docker build --target processwire -t processwire .
# Local development stays on DDEV (see setup.sh); astro/ is not deployed.

ARG NODE_VERSION=24
ARG PHP_VERSION=8.4

# --- CMS app build -----------------------------------------------------------------------

FROM node:${NODE_VERSION}-alpine AS cms-build
WORKDIR /src/cms
COPY cms/package.json cms/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY cms/ ./
# Build-time settings (vite.config.ts): name, theme, accent, duo sidebar color, and Core's public URL for API links.
# VITE_API_URL stays empty: the app calls /api/ on its own origin (nginx proxies it to processwire).
ARG VITE_CMS_NAME=CMS
ARG VITE_CMS_THEME=default
ARG VITE_CMS_ACCENT=
ARG VITE_CMS_SIDEBAR=
ARG CORE_URL=
ENV VITE_CMS_NAME=$VITE_CMS_NAME VITE_CMS_THEME=$VITE_CMS_THEME VITE_CMS_ACCENT=$VITE_CMS_ACCENT VITE_CMS_SIDEBAR=$VITE_CMS_SIDEBAR VITE_API_URL= CMS_API_PROXY=$CORE_URL
RUN npm run build

# --- Docs build --------------------------------------------------------------------------

FROM node:${NODE_VERSION}-alpine AS docs-build
WORKDIR /src/docs
COPY docs/package.json docs/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY docs/ ./
# The brand in the docs title (astro.config.mjs): the home page's title on Core, else this
ARG VITE_CMS_NAME=CMS
ARG CORE_URL=
ENV VITE_CMS_NAME=$VITE_CMS_NAME CMS_API_PROXY=$CORE_URL
RUN npm run build

# --- cms ---------------------------------------------------------------------------------

FROM nginx:1.29-alpine AS cms
COPY docker/nginx/cms.conf /etc/nginx/conf.d/default.conf
COPY --from=cms-build /src/cms/dist /usr/share/nginx/html

# --- docs --------------------------------------------------------------------------------

FROM nginx:1.29-alpine AS docs
COPY docker/nginx/docs.conf /etc/nginx/conf.d/default.conf
COPY --from=docs-build /src/docs/dist /usr/share/nginx/html

# --- processwire (last, so a plain `docker build .` builds ProcessWire) --------------------------

FROM php:${PHP_VERSION}-apache AS processwire

COPY --from=mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions gd intl zip pdo_mysql opcache exif \
	&& apt-get update \
	&& apt-get install -y --no-install-recommends mariadb-client \
	&& rm -rf /var/lib/apt/lists/* \
	&& a2enmod rewrite headers expires remoteip \
	&& mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY docker/processwire/php.ini $PHP_INI_DIR/conf.d/zz-processwire.ini
COPY docker/processwire/apache.conf /etc/apache2/conf-enabled/zz-processwire.conf
COPY docker/processwire/entrypoint.sh /usr/local/bin/processwire-entrypoint
COPY docker/seed/db.sql.gz docker/seed/files.tar.gz docker/seed/seed.env docker/seed/reset-users.php /opt/seed/

WORKDIR /var/www/html
COPY --chown=www-data:www-data index.php .htaccess composer.json ./
COPY --chown=www-data:www-data wire/ wire/
COPY --chown=www-data:www-data site/ site/

# Uploads, sessions, logs, caches and snapshots: mount a volume here
VOLUME /var/www/html/site/assets

ENTRYPOINT ["processwire-entrypoint"]
CMD ["apache2-foreground"]
