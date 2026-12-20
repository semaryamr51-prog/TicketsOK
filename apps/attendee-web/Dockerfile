
FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY . .

RUN npm ci

ARG VITE_API_BASE_URL
ARG VITE_ORGANIZER_APP_URL

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_ORGANIZER_APP_URL=$VITE_ORGANIZER_APP_URL

RUN npm run build -w apps/attendee-web

FROM nginx:alpine

COPY --from=build /app/apps/attendee-web/dist /usr/share/nginx/html

COPY apps/attendee-web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
