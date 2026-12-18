require_relative "config/application"

# Heroku's classic Ruby buildpack runs rake -P with the assets group.
# The synthetic URL is never a database target, even during task discovery.
if Rake.application.options.show_prereqs && ENV["RAILS_GROUPS"] == "assets"
  placeholder = URI::Generic.build(scheme: "mysql2", userinfo: "user:pass", host: "127.0.0.1", path: "/dbname")
  if ENV["DATABASE_URL"] == placeholder.to_s
    ENV.delete("DATABASE_URL")
  elsif ENV["DATABASE_URL"].present?
    abort "R&D: URL genérica inesperada na descoberta de tarefas."
  end
end

Rails.application.load_tasks
