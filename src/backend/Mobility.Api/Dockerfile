FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY Mobility.Domain/Mobility.Domain.csproj Mobility.Domain/
COPY Mobility.Application/Mobility.Application.csproj Mobility.Application/
COPY Mobility.Infrastructure/Mobility.Infrastructure.csproj Mobility.Infrastructure/
COPY Mobility.Api/Mobility.Api.csproj Mobility.Api/
RUN dotnet restore Mobility.Api/Mobility.Api.csproj
COPY Mobility.Domain/ Mobility.Domain/
COPY Mobility.Application/ Mobility.Application/
COPY Mobility.Infrastructure/ Mobility.Infrastructure/
COPY Mobility.Api/ Mobility.Api/
RUN dotnet publish Mobility.Api/Mobility.Api.csproj -c Release --no-restore -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Mobility.Api.dll"]
