Rails.application.routes.draw do
  get "up", to: "rails/health#show"
  devise_for :users, path: "acesso", only: :sessions,
    path_names: { sign_in: "entrar", sign_out: "sair" },
    controllers: { sessions: "sessions" }
  root "portal#index"
  namespace :api, defaults: { format: :json } do
    get "accounts", to: "accounts#index"
    post "accounts", to: "accounts#save"
    get "portal", to: "portal#show"
    post "suppliers", to: "suppliers#create"
    post "suppliers/:id/rules", to: "suppliers#rules"
    get "payments", to: "payments#index"
    resources :drops, only: %i[index create]
    resources :products, only: %i[create show] do
      member do
        post "fields/:field", to: "products#update_field"
        get "file/:field/:version", to: "products#file", constraints: { version: /[0-9]+/ }
      end
    end
  end
end
