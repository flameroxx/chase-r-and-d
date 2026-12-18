Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.active_storage.service = :bucketeer
  config.active_job.queue_adapter = ENV["RD_JOBS"] == "sidekiq" ? :sidekiq : :inline
  config.active_storage.queues.analysis = :active_storage_analysis
  config.active_storage.queues.purge = :active_storage_purge
  config.assume_ssl = true
  config.force_ssl = true
  config.public_file_server.enabled = true
  config.hosts << "rd.chasebrasil.com"
  # Use the exact default Heroku hostname, including its random identifier.
  config.hosts << ENV.fetch("RD_APP_HOST") if ENV["RD_APP_HOST"].present?
  config.log_tags = [:request_id]
  config.logger = ActiveSupport::TaggedLogging.logger($stdout)
  config.log_level = :info
  config.active_record.dump_schema_after_migration = false
  config.action_dispatch.x_sendfile_header = nil
  config.secret_key_base = ENV.fetch("SECRET_KEY_BASE")
end
