class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception, prepend: true
  before_action :private_response
  before_action :authenticate_user!, unless: :devise_controller?

  private

  def private_response
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
  end
end
