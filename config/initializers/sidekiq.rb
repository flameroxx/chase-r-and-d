if Rails.env.production? && ENV["RD_JOBS"] == "sidekiq"
  url = ENV["RD_REDIS_URL"].presence || ENV.fetch("REDIS_URL")
  raise "Use Redis com TLS." unless url.start_with?("rediss://")
  redis = { url: url }
  if ENV["RD_REDIS_CERT_DER"].present?
    require_relative "../../lib/rd_redis_tls"
    redis[:ssl_params] = RdRedisTls.parameters(ENV.fetch("RD_REDIS_CERT_DER"))
  elsif ENV["RD_REDIS_CA"].present?
    redis[:ssl_params] = { ca_file: ENV.fetch("RD_REDIS_CA") }
  end
  Sidekiq.configure_client { |config| config.redis = redis }
  Sidekiq.configure_server { |config| config.redis = redis }
end
