module Api
  class BaseController < ApplicationController
    wrap_parameters false
    rescue_from Portal::Error do |error|
      render json: { error: error.message }, status: error.status
    end
    rescue_from ActiveRecord::RecordNotFound do
      render json: { error: "Registro indisponível." }, status: 404
    end
    rescue_from ActiveRecord::RecordNotUnique, ActiveRecord::Deadlocked do
      render json: { error: "Conflito de atualização. Reabra a ficha." }, status: 409
    end
    rescue_from ActiveRecord::RecordInvalid, ActionController::ParameterMissing do
      render json: { error: "Revise os dados informados." }, status: 422
    end
    rescue_from ActionController::InvalidAuthenticityToken do
      render json: { error: "Sessão inválida. Entre novamente." }, status: 401
    end

    private

    def admin!
      Portal::Error.forbidden! unless current_user.admin?
    end

    def json_body
      raise Portal::Error unless request.media_type == "application/json"
      request.request_parameters
    end
  end
end
