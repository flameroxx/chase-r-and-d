require_relative "config/application"

# The classic Heroku Ruby buildpack supplies a loopback placeholder to rake -P.
# Remove only that exact value during task discovery, before Active Record sees it.
if Rake.application.options.show_prereqs && Rails.env.production? && !ENV.key?("DYNO") && ENV["JAWSDB_URL"].present?
  placeholder = URI::Generic.build(scheme: "mysql2", userinfo: "user:pass", host: "127.0.0.1", path: "/dbname")
  ENV.delete("DATABASE_URL") if ENV["DATABASE_URL"] == placeholder.to_s
end

Rails.application.load_tasks
