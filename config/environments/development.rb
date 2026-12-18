Rails.application.configure do
  config.enable_reloading = true
  config.eager_load = false
  config.consider_all_requests_local = true
  config.active_storage.service = :local
  config.active_job.queue_adapter = :async
  config.active_record.migration_error = :page_load
end
