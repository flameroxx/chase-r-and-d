require_relative "boot"

require "rails"
require "active_record/railtie"
require "active_storage/engine"
require "action_controller/railtie"
require "action_view/railtie"
require "active_job/railtie"
require "action_mailer/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)

module ChaseRd
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "Brasilia"
    config.active_record.default_timezone = :utc
    config.i18n.available_locales = [:"pt-BR", :en]
    config.i18n.default_locale = :"pt-BR"
    config.i18n.fallbacks = [:en]
    config.active_storage.draw_routes = false
    config.active_storage.variant_processor = :disabled
    config.session_store :cookie_store, key: "_chase_rd_session", httponly: true,
      same_site: :lax, secure: Rails.env.production?, expire_after: 8.hours
    config.filter_parameters += %i[password token secret email value notes data photos name]
    config.action_controller.forgery_protection_origin_check = true
  end
end
