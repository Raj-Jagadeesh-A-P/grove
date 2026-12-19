export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 8080),
    nodeEnv: env.NODE_ENV || 'development',
    logLevel: env.LOG_LEVEL || 'info',
    publicBaseUrl: (env.PUBLIC_BASE_URL || 'http://localhost:8080').replace(/\/$/, ''),
    corsOrigin: env.CORS_ORIGIN || '*',
    databaseUrl:
      env.DATABASE_URL ||
      'postgres://hosting_parties:hosting_parties_dev_password@localhost:5432/hosting_parties',
    keycloak: {
      realm: env.KEYCLOAK_REALM || 'hosting-parties',
      clientId: env.KEYCLOAK_CLIENT_ID || 'hosting-parties-web',
      issuer: env.KEYCLOAK_ISSUER || 'http://localhost:8080/auth/realms/hosting-parties',
      jwksUrl:
        env.KEYCLOAK_JWKS_URL ||
        'http://localhost:8080/auth/realms/hosting-parties/protocol/openid-connect/certs',
    },
    s3: {
      endpoint: env.S3_ENDPOINT || 'http://localhost:8333',
      publicEndpoint: env.S3_PUBLIC_ENDPOINT || env.S3_ENDPOINT || 'http://localhost:8333',
      region: env.S3_REGION || 'us-east-1',
      bucket: env.S3_BUCKET || 'party-photos',
      accessKey: env.S3_ACCESS_KEY || 'hosting_parties_s3_key',
      secretKey: env.S3_SECRET_KEY || 'hosting_parties_s3_secret',
      forcePathStyle: String(env.S3_FORCE_PATH_STYLE ?? 'true') !== 'false',
    },
    maxUploadBytes: Number(env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024),
    graphhopper: {
      enabled: String(env.GRAPHHOPPER_ENABLED ?? 'true') !== 'false',
      url: (env.GRAPHHOPPER_URL || 'http://localhost:8989').replace(/\/$/, ''),
      timeoutMs: Number(env.GRAPHHOPPER_TIMEOUT_MS || 5000),
    },
    search: {
      engine: (env.SEARCH_ENGINE || 'opensearch').toLowerCase(),
      opensearchUrl: (env.OPENSEARCH_URL || 'http://localhost:9200').replace(/\/$/, ''),
      indexPrefix: env.OPENSEARCH_INDEX_PREFIX || 'hosting-parties',
      timeoutMs: Number(env.OPENSEARCH_TIMEOUT_MS || 5000),
    },
    inviteSigningSecret: env.INVITE_SIGNING_SECRET || 'dev-insecure-invite-secret-change-me',
    devAllowHeaderAuth: String(env.DEV_ALLOW_HEADER_AUTH || 'false') === 'true',
  };
}
