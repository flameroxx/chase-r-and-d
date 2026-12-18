module Api
  class PaymentsController < BaseController
    before_action :admin!

    def index
      render json: Portal::Presenter.new(current_user).payments
    end
  end
end
