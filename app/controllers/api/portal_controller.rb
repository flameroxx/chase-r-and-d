module Api
  class PortalController < BaseController
    def show
      render json: Portal::Presenter.new(current_user).panel
    end
  end
end
