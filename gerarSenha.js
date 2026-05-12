const bcrypt = require('bcrypt')

bcrypt.hash('24032011', 10).then(hash => {
    console.log(hash)
})