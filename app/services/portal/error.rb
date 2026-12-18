module Portal
  class Error < StandardError
    attr_reader :status

    def initialize(message = "Revise os dados informados.", status: 422)
      @status = status
      super(message)
    end

    def self.conflict!
      raise new("Os dados mudaram. Reabra a ficha antes de salvar.", status: 409)
    end

    def self.forbidden!
      raise new("Sem permissão para esta ação.", status: 403)
    end
  end
end
