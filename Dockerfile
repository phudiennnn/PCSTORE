FROM node:22-bookworm-slim AS storefront
WORKDIR /src
COPY PCStore.Web/package.json PCStore.Web/package-lock.json ./
RUN npm ci --include=dev
COPY PCStore.Web/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS build
WORKDIR /src
COPY PCStore.Core/PCStore.Core.csproj PCStore.Core/
COPY PCStore.Infrastructure/PCStore.Infrastructure.csproj PCStore.Infrastructure/
COPY PCStore.API/PCStore.API.csproj PCStore.API/
RUN dotnet restore PCStore.API/PCStore.API.csproj
COPY PCStore.Core/ PCStore.Core/
COPY PCStore.Infrastructure/ PCStore.Infrastructure/
COPY PCStore.API/ PCStore.API/
COPY --from=storefront /src/dist/ PCStore.API/wwwroot/
RUN dotnet publish PCStore.API/PCStore.API.csproj -c Release --no-restore -o /out /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble AS runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install --no-install-recommends -y postgresql-client \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/App_Data/Backups \
    && chown -R "$APP_UID" /app/App_Data
COPY --from=build /out/ ./
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
USER $APP_UID
ENTRYPOINT ["dotnet", "PCStore.API.dll"]
