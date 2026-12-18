require "io/console"

namespace :rd do
  desc "Cria o primeiro administrador do R&D em terminal interativo"
  task bootstrap: :environment do
    abort "Já existe um administrador." if User.exists?(admin: true)
    abort "Use um terminal interativo." unless $stdin.tty?
    print "E-mail do administrador? "
    email = $stdin.gets.to_s.strip
    print "Senha individual (12 a 72 bytes)? "
    password = $stdin.noecho(&:gets).to_s.chomp
    print "\nConfirme a senha? "
    confirmation = $stdin.noecho(&:gets).to_s.chomp
    User.create!(email: email, password: password, password_confirmation: confirmation, admin: true)
    puts "\nAdministrador criado."
  end
end
