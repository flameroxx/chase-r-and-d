class SessionsController < Devise::SessionsController
  layout false
  rate_limit to: 10, within: 5.minutes, only: :create, store: ActiveSupport::Cache::MemoryStore.new,
    with: -> { render plain: "Aguarde alguns minutos antes de tentar novamente.", status: 429 }

  def new
    render "sessions/new"
  end

  private

  def after_sign_out_path_for(_scope)
    new_user_session_path
  end
end
